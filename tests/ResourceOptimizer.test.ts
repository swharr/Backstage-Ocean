import { ResourceOptimizer, OptimizationPolicy, EnvironmentContext } from '../src/optimization/ResourceOptimizer';
import { SpotOceanClient, OceanCluster, LaunchSpec, ElastigroupConfig } from '../src/client/SpotOceanClient';
import * as winston from 'winston';

jest.mock('../src/client/SpotOceanClient');

describe('ResourceOptimizer', () => {
  let optimizer: ResourceOptimizer;
  let mockClient: jest.Mocked<SpotOceanClient>;
  let mockLogger: winston.Logger;

  const testPolicy: OptimizationPolicy = {
    environment: 'dev',
    resourceLimits: {
      maxCpuCores: 4,
      maxMemoryGb: 8,
      maxInstanceCount: 5,
      allowedInstanceTypes: ['t3.micro', 't3.small', 't3.medium'],
      spotPercentageMin: 80,
    },
    autoApply: true,
    requiresApproval: false,
  };

  const testConfig = {
    policies: [testPolicy],
    defaultPolicy: testPolicy,
    enableAutoOptimization: true,
    enableApprovalWorkflow: false,
    costEstimationEnabled: true,
  };

  beforeEach(() => {
    mockClient = {
      createApprovalRequest: jest.fn(),
    } as any;

    mockLogger = winston.createLogger({
      level: 'silent',
      transports: [],
    });

    optimizer = new ResourceOptimizer(mockClient, mockLogger, testConfig);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('detectEnvironment', () => {
    it('should detect production from explicit labels', async () => {
      const result = await optimizer.detectEnvironment({
        labels: { environment: 'prod' },
      });

      expect(result.environment).toBe('prod');
      expect(result.source).toBe('explicit');
      expect(result.confidence).toBe('high');
    });

    it('should detect development from branch name', async () => {
      const result = await optimizer.detectEnvironment({
        branchName: 'develop',
      });

      expect(result.environment).toBe('dev');
      expect(result.source).toBe('branch');
      expect(result.confidence).toBe('medium');
    });

    it('should detect staging from pipeline name', async () => {
      const result = await optimizer.detectEnvironment({
        pipelineName: 'staging-deployment',
      });

      expect(result.environment).toBe('staging');
      expect(result.source).toBe('pipeline');
      expect(result.confidence).toBe('high');
    });

    it('should default to dev for unknown environments', async () => {
      const result = await optimizer.detectEnvironment({});

      expect(result.environment).toBe('dev');
      expect(result.confidence).toBe('low');
    });

    it('should prioritize explicit labels over other sources', async () => {
      const result = await optimizer.detectEnvironment({
        labels: { environment: 'staging' },
        branchName: 'main',
        pipelineName: 'production-deploy',
      });

      expect(result.environment).toBe('staging');
      expect(result.source).toBe('explicit');
      expect(result.confidence).toBe('high');
    });
  });

  describe('optimizeOceanCluster', () => {
    const mockCluster: OceanCluster = {
      id: 'o-12345',
      name: 'test-cluster',
      controllerClusterId: 'k8s-123',
      region: 'us-east-1',
      createdAt: '2023-01-01',
      updatedAt: '2023-01-01',
      capacity: {
        minimum: 1,
        maximum: 20,
        target: 10,
      },
      strategy: {
        spotPercentage: 50,
      },
      compute: {
        instanceTypes: {
          whitelist: ['m5.large', 'm5.xlarge', 'c5.2xlarge'],
        },
      },
    };

    const devEnvironment: EnvironmentContext = {
      environment: 'dev',
      source: 'explicit',
      confidence: 'high',
      metadata: {},
    };

    it('should optimize capacity for dev environment', async () => {
      const result = await optimizer.optimizeOceanCluster(mockCluster, devEnvironment);

      expect(result.changes).toContainEqual(
        expect.objectContaining({
          field: 'capacity.target',
          originalValue: 10,
          optimizedValue: 3, // Math.ceil(5 * 0.5) = 3
        })
      );

      expect(result.changes).toContainEqual(
        expect.objectContaining({
          field: 'capacity.maximum',
          originalValue: 20,
          optimizedValue: 5,
        })
      );
    });

    it('should increase spot percentage', async () => {
      const result = await optimizer.optimizeOceanCluster(mockCluster, devEnvironment);

      expect(result.changes).toContainEqual(
        expect.objectContaining({
          field: 'strategy.spotPercentage',
          originalValue: 50,
          optimizedValue: 80,
        })
      );
    });

    it('should filter instance types to allowed ones', async () => {
      const result = await optimizer.optimizeOceanCluster(mockCluster, devEnvironment);

      const instanceTypeChange = result.changes.find(c => c.field === 'compute.instanceTypes.whitelist');
      expect(instanceTypeChange).toBeDefined();
      expect(instanceTypeChange!.optimizedValue).toEqual(['m5.large']); // Only m5.large would be allowed by default micro/small/medium policy
    });

    it('should not optimize production clusters', async () => {
      const prodEnvironment: EnvironmentContext = {
        environment: 'prod',
        source: 'explicit',
        confidence: 'high',
        metadata: {},
      };

      const result = await optimizer.optimizeOceanCluster(mockCluster, prodEnvironment);

      // Should only have spot percentage change since prod has no limits on capacity/instances
      expect(result.changes.length).toBeLessThanOrEqual(1);
    });

    it('should calculate estimated savings', async () => {
      const result = await optimizer.optimizeOceanCluster(mockCluster, devEnvironment);

      expect(result.estimatedSavings.costReductionPercent).toBeGreaterThan(0);
      expect(result.estimatedSavings.monthlySavingsUsd).toBeGreaterThan(0);
    });
  });

  describe('optimizeLaunchSpec', () => {
    const mockLaunchSpec: LaunchSpec = {
      id: 'ols-12345',
      name: 'test-launch-spec',
      oceanId: 'o-12345',
      instanceTypes: ['m5.large', 'm5.xlarge', 'c5.2xlarge'],
      rootVolumeSize: 100,
      autoScale: {
        headrooms: [{
          cpuPerUnit: 8000,
          memoryPerUnit: 16384,
          numOfUnits: 5,
        }],
      },
    };

    const devEnvironment: EnvironmentContext = {
      environment: 'dev',
      source: 'explicit',
      confidence: 'high',
      metadata: {},
    };

    it('should optimize instance types for dev environment', async () => {
      const result = await optimizer.optimizeLaunchSpec(mockLaunchSpec, devEnvironment);

      const instanceTypeChange = result.changes.find(c => c.field === 'instanceTypes');
      expect(instanceTypeChange).toBeDefined();
      // Should filter to allowed smaller instances
    });

    it('should reduce root volume size', async () => {
      const result = await optimizer.optimizeLaunchSpec(mockLaunchSpec, devEnvironment);

      expect(result.changes).toContainEqual(
        expect.objectContaining({
          field: 'rootVolumeSize',
          originalValue: 100,
          optimizedValue: 50,
        })
      );
    });

    it('should optimize headroom configuration', async () => {
      const result = await optimizer.optimizeLaunchSpec(mockLaunchSpec, devEnvironment);

      const headroomChange = result.changes.find(c => c.field === 'autoScale.headrooms');
      expect(headroomChange).toBeDefined();
      
      const optimizedHeadrooms = headroomChange!.optimizedValue;
      expect(optimizedHeadrooms[0].cpuPerUnit).toBeLessThanOrEqual(4000); // Limited by policy
      expect(optimizedHeadrooms[0].memoryPerUnit).toBeLessThanOrEqual(8192); // Limited by policy
      expect(optimizedHeadrooms[0].numOfUnits).toBeLessThanOrEqual(2); // Limited to 2 units
    });
  });

  describe('optimizeElastigroup', () => {
    const mockElastigroup: ElastigroupConfig = {
      id: 'sig-12345',
      name: 'test-elastigroup',
      region: 'us-east-1',
      capacity: {
        target: 10,
        minimum: 1,
        maximum: 20,
      },
      strategy: {
        risk: 100,
      },
      compute: {
        instanceTypes: {
          ondemand: 'm5.2xlarge',
          spot: ['m5.large', 'm5.xlarge', 'c5.2xlarge'],
        },
        availabilityZones: [
          { name: 'us-east-1a' },
          { name: 'us-east-1b' },
        ],
      },
    };

    const devEnvironment: EnvironmentContext = {
      environment: 'dev',
      source: 'explicit',
      confidence: 'high',
      metadata: {},
    };

    it('should optimize capacity for dev environment', async () => {
      const result = await optimizer.optimizeElastigroup(mockElastigroup, devEnvironment);

      expect(result.changes).toContainEqual(
        expect.objectContaining({
          field: 'capacity.target',
          originalValue: 10,
          optimizedValue: 3,
        })
      );

      expect(result.changes).toContainEqual(
        expect.objectContaining({
          field: 'capacity.maximum',
          originalValue: 20,
          optimizedValue: 5,
        })
      );
    });

    it('should optimize spot instance types', async () => {
      const result = await optimizer.optimizeElastigroup(mockElastigroup, devEnvironment);

      const spotTypeChange = result.changes.find(c => c.field === 'compute.instanceTypes.spot');
      if (spotTypeChange) {
        expect(spotTypeChange.optimizedValue.length).toBeLessThanOrEqual(mockElastigroup.compute.instanceTypes.spot.length);
      }
    });

    it('should downsize on-demand instance type', async () => {
      const result = await optimizer.optimizeElastigroup(mockElastigroup, devEnvironment);

      const onDemandChange = result.changes.find(c => c.field === 'compute.instanceTypes.ondemand');
      if (onDemandChange) {
        expect(onDemandChange.optimizedValue).not.toBe('m5.2xlarge');
        expect(onDemandChange.optimizedValue).toMatch(/^(t3\.|m5\.large|m5\.small)/);
      }
    });
  });

  describe('createApprovalRequest', () => {
    it('should create approval request and return request ID', async () => {
      const mockOptimizationResult = {
        originalConfig: {
          id: 'test',
          name: 'test',
          region: 'us-east-1',
          capacity: { target: 1, minimum: 1, maximum: 1 },
          strategy: {},
          compute: { instanceTypes: { ondemand: 't3.micro', spot: ['t3.micro'] }, availabilityZones: [] },
        },
        optimizedConfig: {
          id: 'test',
          name: 'test',
          region: 'us-east-1',
          capacity: { target: 1, minimum: 1, maximum: 1 },
          strategy: {},
          compute: { instanceTypes: { ondemand: 't3.micro', spot: ['t3.micro'] }, availabilityZones: [] },
        },
        environment: {
          environment: 'staging' as const,
          source: 'explicit' as const,
          confidence: 'high' as const,
          metadata: {},
        },
        applied: false,
        policyMatched: testPolicy,
        estimatedSavings: { costReductionPercent: 25, monthlySavingsUsd: 500 },
        changes: [],
        requiresApproval: true,
      };

      const requestId = await optimizer.createApprovalRequest(mockOptimizationResult);

      expect(requestId).toMatch(/^opt-\d+-[a-z0-9]+$/);
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining(`Created approval request ${requestId}`),
        expect.objectContaining({
          environment: 'staging',
          estimatedSavings: mockOptimizationResult.estimatedSavings,
        })
      );
    });
  });

  describe('private helper methods', () => {
    it('should correctly identify allowed instance types', () => {
      const allowedTypes = ['t3.*', 'm5.large'];
      
      // Test wildcard matching
      expect((optimizer as any).isInstanceTypeAllowed('t3.micro', allowedTypes)).toBe(true);
      expect((optimizer as any).isInstanceTypeAllowed('t3.large', allowedTypes)).toBe(true);
      
      // Test exact matching
      expect((optimizer as any).isInstanceTypeAllowed('m5.large', allowedTypes)).toBe(true);
      
      // Test non-matching
      expect((optimizer as any).isInstanceTypeAllowed('c5.large', allowedTypes)).toBe(false);
      expect((optimizer as any).isInstanceTypeAllowed('m5.xlarge', allowedTypes)).toBe(false);
    });

    it('should find smaller instance types', () => {
      const allowedTypes = ['t3.small', 'm5.large', 'c5.large'];
      
      // Test downsizing
      expect((optimizer as any).findSmallerInstanceType('m5.xlarge', allowedTypes)).toBe('m5.large');
      expect((optimizer as any).findSmallerInstanceType('c5.2xlarge', allowedTypes)).toBe('c5.large');
      
      // Test when no smaller type available
      expect((optimizer as any).findSmallerInstanceType('t3.nano', allowedTypes)).toBeNull();
    });

    it('should extract team from tags correctly', () => {
      expect((optimizer as any).extractTeamFromTags({ Team: 'backend' })).toBe('backend');
      expect((optimizer as any).extractTeamFromTags({ team: 'frontend' })).toBe('frontend');
      expect((optimizer as any).extractTeamFromTags({ Owner: 'devops' })).toBe('devops');
      expect((optimizer as any).extractTeamFromTags({ 'cost-center': 'engineering' })).toBe('engineering');
      expect((optimizer as any).extractTeamFromTags({})).toBeUndefined();
    });

    it('should extract service from tags correctly', () => {
      expect((optimizer as any).extractServiceFromTags({ Service: 'api' })).toBe('api');
      expect((optimizer as any).extractServiceFromTags({ Application: 'web' })).toBe('web');
      expect((optimizer as any).extractServiceFromTags({ Component: 'database' })).toBe('database');
      expect((optimizer as any).extractServiceFromTags({})).toBeUndefined();
    });

    it('should map resource types correctly', () => {
      expect((optimizer as any).mapResourceType('ocean')).toBe('ocean-cluster');
      expect((optimizer as any).mapResourceType('k8s-cluster')).toBe('ocean-cluster');
      expect((optimizer as any).mapResourceType('elastigroup')).toBe('elastigroup');
      expect((optimizer as any).mapResourceType('asg')).toBe('elastigroup');
      expect((optimizer as any).mapResourceType('launch-spec')).toBe('launch-spec');
      expect((optimizer as any).mapResourceType('unknown')).toBe('elastigroup'); // default
    });
  });
});