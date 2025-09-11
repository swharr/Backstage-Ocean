import { OptimizationClient, OptimizationClientConfig } from '../src/optimization/OptimizationClient';
import { SpotOceanClient, OceanCluster, LaunchSpec, ElastigroupConfig } from '../src/client/SpotOceanClient';
import * as winston from 'winston';

jest.mock('../src/client/SpotOceanClient');

describe('OptimizationClient', () => {
  let optimizationClient: OptimizationClient;
  let mockSpotClient: jest.Mocked<SpotOceanClient>;
  let mockLogger: winston.Logger;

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
  };

  const mockLaunchSpec: LaunchSpec = {
    id: 'ols-12345',
    name: 'test-launch-spec',
    oceanId: 'o-12345',
    instanceTypes: ['m5.large', 'm5.xlarge'],
    rootVolumeSize: 100,
  };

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
        ondemand: 'm5.large',
        spot: ['m5.large', 'm5.xlarge'],
      },
      availabilityZones: [
        { name: 'us-east-1a' },
      ],
    },
  };

  beforeEach(() => {
    mockSpotClient = {
      getOceanCluster: jest.fn(),
      getOceanClusters: jest.fn(),
      getLaunchSpecs: jest.fn(),
      getElastigroup: jest.fn(),
      getElastigroups: jest.fn(),
    } as any;

    mockLogger = winston.createLogger({
      level: 'silent',
      transports: [],
    });

    const config: OptimizationClientConfig = {
      spotOceanClient: mockSpotClient,
      logger: mockLogger,
      enableOptimization: true,
      enableInterception: true,
    };

    optimizationClient = new OptimizationClient(config);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('optimizeOceanCluster', () => {
    it('should optimize existing cluster', async () => {
      mockSpotClient.getOceanCluster.mockResolvedValue(mockCluster);

      const result = await optimizationClient.optimizeOceanCluster('o-12345', 'dev');

      expect(mockSpotClient.getOceanCluster).toHaveBeenCalledWith('o-12345');
      expect(result.environment.environment).toBe('dev');
      expect(result.changes.length).toBeGreaterThan(0);
    });

    it('should throw error for non-existent cluster', async () => {
      mockSpotClient.getOceanCluster.mockResolvedValue(null);

      await expect(
        optimizationClient.optimizeOceanCluster('non-existent')
      ).rejects.toThrow('Ocean cluster non-existent not found');
    });

    it('should detect environment from context when no override provided', async () => {
      mockSpotClient.getOceanCluster.mockResolvedValue(mockCluster);

      const requestContext = {
        requestId: 'test-request',
        timestamp: new Date(),
        kubernetesContext: {
          labels: { environment: 'staging' },
        },
      };

      const result = await optimizationClient.optimizeOceanCluster('o-12345', undefined, requestContext);

      expect(result.environment.environment).toBe('staging');
    });
  });

  describe('optimizeLaunchSpec', () => {
    it('should optimize existing launch spec', async () => {
      mockSpotClient.getOceanClusters.mockResolvedValue([mockCluster]);
      mockSpotClient.getLaunchSpecs.mockResolvedValue([mockLaunchSpec]);

      const result = await optimizationClient.optimizeLaunchSpec('ols-12345', 'dev');

      expect(mockSpotClient.getOceanClusters).toHaveBeenCalled();
      expect(mockSpotClient.getLaunchSpecs).toHaveBeenCalledWith('o-12345');
      expect(result.environment.environment).toBe('dev');
    });

    it('should throw error for non-existent launch spec', async () => {
      mockSpotClient.getOceanClusters.mockResolvedValue([mockCluster]);
      mockSpotClient.getLaunchSpecs.mockResolvedValue([]);

      await expect(
        optimizationClient.optimizeLaunchSpec('non-existent')
      ).rejects.toThrow('Launch spec non-existent not found');
    });
  });

  describe('optimizeElastigroup', () => {
    it('should optimize existing elastigroup', async () => {
      mockSpotClient.getElastigroup.mockResolvedValue(mockElastigroup);

      const result = await optimizationClient.optimizeElastigroup('sig-12345', 'dev');

      expect(mockSpotClient.getElastigroup).toHaveBeenCalledWith('sig-12345');
      expect(result.environment.environment).toBe('dev');
    });

    it('should throw error for non-existent elastigroup', async () => {
      mockSpotClient.getElastigroup.mockResolvedValue(null);

      await expect(
        optimizationClient.optimizeElastigroup('non-existent')
      ).rejects.toThrow('Elastigroup non-existent not found');
    });
  });

  describe('batchOptimize', () => {
    const batchRequest = {
      resources: [
        { id: 'o-1', type: 'ocean-cluster' as const, config: mockCluster },
        { id: 'ols-1', type: 'launch-spec' as const, config: mockLaunchSpec },
        { id: 'sig-1', type: 'elastigroup' as const, config: mockElastigroup },
      ],
      environmentOverride: 'dev',
      dryRun: true,
    };

    it('should process all resources in batch', async () => {
      const result = await optimizationClient.batchOptimize(batchRequest);

      expect(result.totalProcessed).toBe(3);
      expect(result.results).toHaveLength(3);
      expect(result.errors).toHaveLength(0);
    });

    it('should handle errors in batch processing', async () => {
      const invalidRequest = {
        resources: [
          { id: 'invalid', type: 'unknown' as any, config: {} as any },
        ],
        dryRun: true,
      };

      const result = await optimizationClient.batchOptimize(invalidRequest);

      expect(result.totalProcessed).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].resourceId).toBe('invalid');
    });

    it('should calculate total savings correctly', async () => {
      const result = await optimizationClient.batchOptimize(batchRequest);

      expect(result.totalSavings.costReductionPercent).toBeGreaterThanOrEqual(0);
      expect(result.totalSavings.monthlySavingsUsd).toBeGreaterThanOrEqual(0);
    });
  });

  describe('interceptOceanClusterRequest', () => {
    const requestContext = {
      requestId: 'test-request',
      timestamp: new Date(),
      userId: 'test-user',
    };

    it('should intercept cluster request', async () => {
      const result = await optimizationClient.interceptOceanClusterRequest(mockCluster, requestContext);

      expect(result.intercepted).toBe(true);
      expect(result.appliedConfig).toBeDefined();
    });

    it('should skip interception when disabled', async () => {
      const config: OptimizationClientConfig = {
        spotOceanClient: mockSpotClient,
        logger: mockLogger,
        enableInterception: false,
      };

      const disabledClient = new OptimizationClient(config);
      const result = await disabledClient.interceptOceanClusterRequest(mockCluster, requestContext);

      expect(result.intercepted).toBe(false);
      expect(result.approved).toBe(true);
      expect(result.appliedConfig).toBe(mockCluster);
    });
  });

  describe('scanAllResources', () => {
    it('should scan all resources for optimization opportunities', async () => {
      mockSpotClient.getOceanClusters.mockResolvedValue([mockCluster]);
      mockSpotClient.getLaunchSpecs.mockResolvedValue([mockLaunchSpec]);
      mockSpotClient.getElastigroups.mockResolvedValue([mockElastigroup]);

      const result = await optimizationClient.scanAllResources('dev');

      expect(result.totalProcessed).toBe(3); // 1 cluster + 1 launch spec + 1 elastigroup
      expect(mockSpotClient.getOceanClusters).toHaveBeenCalled();
      expect(mockSpotClient.getLaunchSpecs).toHaveBeenCalledWith('o-12345');
      expect(mockSpotClient.getElastigroups).toHaveBeenCalled();
    });

    it('should handle errors during scanning', async () => {
      mockSpotClient.getOceanClusters.mockRejectedValue(new Error('API Error'));

      await expect(optimizationClient.scanAllResources()).rejects.toThrow('API Error');
    });
  });

  describe('getOptimizationSummary', () => {
    it('should return optimization summary', async () => {
      const summary = await optimizationClient.getOptimizationSummary();

      expect(summary).toBeDefined();
      expect(summary.totalResourcesOptimized).toBeGreaterThanOrEqual(0);
      expect(summary.totalSavingsPercent).toBeGreaterThanOrEqual(0);
      expect(summary.totalMonthlySavingsUsd).toBeGreaterThanOrEqual(0);
      expect(summary.optimizationsByEnvironment).toBeDefined();
      expect(summary.optimizationsByResourceType).toBeDefined();
    });

    it('should accept custom time range', async () => {
      const timeRange = {
        start: new Date('2023-01-01'),
        end: new Date('2023-01-31'),
      };

      const summary = await optimizationClient.getOptimizationSummary(timeRange);

      expect(summary).toBeDefined();
    });
  });

  describe('getOptimizationRecommendations', () => {
    it('should return recommendations for resource', async () => {
      const recommendations = await optimizationClient.getOptimizationRecommendations('o-12345');

      expect(recommendations.resourceId).toBe('o-12345');
      expect(recommendations.recommendations).toBeDefined();
      expect(Array.isArray(recommendations.recommendations)).toBe(true);
    });

    it('should include different recommendation categories', async () => {
      const recommendations = await optimizationClient.getOptimizationRecommendations('o-12345');

      const capacityRec = recommendations.recommendations.find(r => r.category === 'capacity');
      const spotRec = recommendations.recommendations.find(r => r.category === 'spot-percentage');

      expect(capacityRec).toBeDefined();
      expect(spotRec).toBeDefined();
      expect(capacityRec!.estimatedSavings).toBeGreaterThan(0);
    });
  });

  describe('policy management', () => {
    it('should provide access to policy manager', () => {
      const policyManager = optimizationClient.getPolicyManager();
      
      expect(policyManager).toBeDefined();
      expect(typeof policyManager.getPolicy).toBe('function');
    });

    it('should allow updating optimization policies', async () => {
      const success = await optimizationClient.updateOptimizationPolicy('dev', {
        resourceLimits: {
          maxCpuCores: 6,
          maxMemoryGb: 12,
          maxInstanceCount: 8,
          allowedInstanceTypes: ['t3.*'],
          spotPercentageMin: 85,
        },
      });

      expect(success).toBe(true);

      const updatedPolicy = optimizationClient.getPolicyManager().getPolicy('dev');
      expect(updatedPolicy.resourceLimits.maxCpuCores).toBe(6);
    });
  });

  describe('error handling', () => {
    it('should handle API errors gracefully', async () => {
      mockSpotClient.getOceanCluster.mockRejectedValue(new Error('Spot API Error'));

      await expect(
        optimizationClient.optimizeOceanCluster('o-12345')
      ).rejects.toThrow('Spot API Error');
    });

    it('should log optimization actions', async () => {
      const logSpy = jest.spyOn(mockLogger, 'info');
      mockSpotClient.getOceanClusters.mockResolvedValue([mockCluster]);
      mockSpotClient.getLaunchSpecs.mockResolvedValue([]);
      mockSpotClient.getElastigroups.mockResolvedValue([]);

      await optimizationClient.scanAllResources();

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Scanning'),
        expect.any(Object)
      );
    });
  });
});