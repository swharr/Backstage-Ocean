import { SpotOceanEntityProvider } from '../src/providers/SpotOceanEntityProvider';
import { SpotOceanClient } from '../src/client/SpotOceanClient';
import { TaskRunner, PluginTaskScheduler } from '@backstage/backend-tasks';
import { ConfigReader } from '@backstage/config';
import * as winston from 'winston';

jest.mock('../src/client/SpotOceanClient');

describe('SpotOceanEntityProvider', () => {
  let entityProvider: SpotOceanEntityProvider;
  let mockClient: jest.Mocked<SpotOceanClient>;
  let mockScheduler: jest.Mocked<PluginTaskScheduler>;
  let mockTaskRunner: jest.Mocked<TaskRunner>;
  let mockLogger: winston.Logger;

  const mockOceanClusters = [
    {
      id: 'o-12345',
      name: 'production-cluster',
      controllerClusterId: 'k8s-prod-123',
      region: 'us-east-1',
      createdAt: '2023-01-01T00:00:00Z',
      updatedAt: '2023-06-01T00:00:00Z',
      capacity: {
        minimum: 1,
        maximum: 20,
        target: 10,
      },
      strategy: {
        spotPercentage: 80,
      },
      compute: {
        instanceTypes: {
          whitelist: ['m5.large', 'm5.xlarge', 'c5.large'],
        },
      },
    },
    {
      id: 'o-67890',
      name: 'staging-cluster',
      controllerClusterId: 'k8s-staging-456',
      region: 'us-west-2',
      createdAt: '2023-02-01T00:00:00Z',
      updatedAt: '2023-06-15T00:00:00Z',
      capacity: {
        minimum: 1,
        maximum: 10,
        target: 5,
      },
      strategy: {
        spotPercentage: 90,
      },
    },
  ];

  const mockLaunchSpecs = [
    {
      id: 'ols-11111',
      name: 'web-app-launch-spec',
      oceanId: 'o-12345',
      instanceTypes: ['m5.large', 'm5.xlarge'],
      rootVolumeSize: 100,
      autoScale: {
        headrooms: [{
          cpuPerUnit: 4000,
          memoryPerUnit: 8192,
          numOfUnits: 2,
        }],
      },
    },
    {
      id: 'ols-22222',
      name: 'worker-launch-spec',
      oceanId: 'o-12345',
      instanceTypes: ['c5.large', 'c5.xlarge'],
      rootVolumeSize: 50,
    },
  ];

  const mockElastigroups = [
    {
      id: 'sig-33333',
      name: 'legacy-elastigroup',
      region: 'us-east-1',
      capacity: {
        target: 5,
        minimum: 1,
        maximum: 10,
      },
      strategy: {
        risk: 80,
      },
      compute: {
        instanceTypes: {
          ondemand: 'm5.large',
          spot: ['m5.large', 'm5.xlarge'],
        },
        availabilityZones: [
          { name: 'us-east-1a' },
          { name: 'us-east-1b' },
        ],
      },
    },
  ];

  beforeEach(() => {
    mockClient = {
      getOceanClusters: jest.fn(),
      getLaunchSpecs: jest.fn(),
      getElastigroups: jest.fn(),
    } as any;

    mockTaskRunner = {
      run: jest.fn(),
    } as any;

    mockScheduler = {
      createScheduledTaskRunner: jest.fn().mockReturnValue(mockTaskRunner),
    } as any;

    mockLogger = winston.createLogger({
      level: 'silent',
      transports: [],
    });

    const config = new ConfigReader({
      catalog: {
        providers: {
          spotOcean: {
            default: {
              accountId: 'act-12345',
              token: 'test-token',
              schedule: {
                frequency: { minutes: 30 },
                timeout: { minutes: 10 },
              },
            },
          },
        },
      },
    });

    entityProvider = SpotOceanEntityProvider.fromConfig(config, {
      logger: mockLogger,
      scheduler: mockScheduler,
    });

    // Inject mock client
    (entityProvider as any).client = mockClient;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('configuration', () => {
    it('should create provider from config', () => {
      expect(entityProvider).toBeDefined();
      expect(entityProvider.getProviderName()).toBe('SpotOceanEntityProvider:default');
    });

    it('should handle multiple provider configs', () => {
      const multiConfig = new ConfigReader({
        catalog: {
          providers: {
            spotOcean: {
              production: {
                accountId: 'act-prod',
                token: 'prod-token',
              },
              staging: {
                accountId: 'act-staging',
                token: 'staging-token',
              },
            },
          },
        },
      });

      const prodProvider = SpotOceanEntityProvider.fromConfig(multiConfig, {
        logger: mockLogger,
        scheduler: mockScheduler,
        id: 'production',
      });

      expect(prodProvider.getProviderName()).toBe('SpotOceanEntityProvider:production');
    });

    it('should validate required configuration', () => {
      const invalidConfig = new ConfigReader({
        catalog: {
          providers: {
            spotOcean: {
              default: {
                // Missing required fields
              },
            },
          },
        },
      });

      expect(() => {
        SpotOceanEntityProvider.fromConfig(invalidConfig, {
          logger: mockLogger,
          scheduler: mockScheduler,
        });
      }).toThrow();
    });
  });

  describe('entity discovery', () => {
    beforeEach(() => {
      mockClient.getOceanClusters.mockResolvedValue(mockOceanClusters);
      mockClient.getLaunchSpecs.mockImplementation((oceanId) => {
        if (oceanId === 'o-12345') {
          return Promise.resolve(mockLaunchSpecs);
        }
        return Promise.resolve([]);
      });
      mockClient.getElastigroups.mockResolvedValue(mockElastigroups);
    });

    it('should discover Ocean cluster entities', async () => {
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      await entityProvider.connect(connection);

      expect(connection.applyMutation).toHaveBeenCalled();
      const mutation = connection.applyMutation.mock.calls[0][0];
      
      const entities = mutation.entities;
      const clusterEntities = entities.filter((e: any) => e.spec?.type === 'ocean-cluster');
      
      expect(clusterEntities).toHaveLength(2);
      
      const prodCluster = clusterEntities.find((e: any) => e.metadata.name === 'ocean-cluster-production-cluster');
      expect(prodCluster).toBeDefined();
      expect(prodCluster.metadata.annotations['spot.io/ocean-cluster-id']).toBe('o-12345');
      expect(prodCluster.metadata.annotations['spot.io/account-id']).toBe('act-12345');
      expect(prodCluster.metadata.annotations['spot.io/region']).toBe('us-east-1');
    });

    it('should discover Launch Spec entities', async () => {
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      await entityProvider.connect(connection);

      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      const launchSpecEntities = entities.filter((e: any) => e.spec?.type === 'ocean-launch-spec');
      
      expect(launchSpecEntities).toHaveLength(2);
      
      const webAppSpec = launchSpecEntities.find((e: any) => e.metadata.name === 'ocean-launch-spec-web-app-launch-spec');
      expect(webAppSpec).toBeDefined();
      expect(webAppSpec.metadata.annotations['spot.io/ocean-launch-spec-id']).toBe('ols-11111');
      expect(webAppSpec.metadata.annotations['spot.io/ocean-cluster-id']).toBe('o-12345');
      expect(webAppSpec.spec.dependsOn).toContain('resource:ocean-cluster-production-cluster');
    });

    it('should discover Elastigroup entities', async () => {
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      await entityProvider.connect(connection);

      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      const elastigroupEntities = entities.filter((e: any) => e.spec?.type === 'elastigroup');
      
      expect(elastigroupEntities).toHaveLength(1);
      
      const elastigroup = elastigroupEntities[0];
      expect(elastigroup.metadata.name).toBe('elastigroup-legacy-elastigroup');
      expect(elastigroup.metadata.annotations['spot.io/elastigroup-id']).toBe('sig-33333');
      expect(elastigroup.metadata.annotations['spot.io/region']).toBe('us-east-1');
    });

    it('should set appropriate entity metadata', async () => {
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      await entityProvider.connect(connection);

      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      
      entities.forEach((entity: any) => {
        expect(entity.apiVersion).toBe('backstage.io/v1alpha1');
        expect(entity.kind).toBe('Resource');
        expect(entity.metadata.name).toBeDefined();
        expect(entity.metadata.annotations).toBeDefined();
        expect(entity.metadata.annotations['backstage.io/managed-by-location']).toContain('spot-ocean-provider');
        expect(entity.metadata.annotations['backstage.io/managed-by-origin-location']).toContain('spot-ocean-provider');
        expect(entity.spec.type).toMatch(/^(ocean-cluster|ocean-launch-spec|elastigroup)$/);
        expect(entity.spec.owner).toBe('unknown');
      });
    });

    it('should handle API errors gracefully', async () => {
      mockClient.getOceanClusters.mockRejectedValue(new Error('API Error'));
      
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      const logSpy = jest.spyOn(mockLogger, 'error');

      await expect(entityProvider.connect(connection)).rejects.toThrow('API Error');
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to discover entities'),
        expect.any(Object)
      );
    });

    it('should handle partial failures', async () => {
      mockClient.getOceanClusters.mockResolvedValue(mockOceanClusters);
      mockClient.getLaunchSpecs.mockRejectedValue(new Error('Launch spec API error'));
      mockClient.getElastigroups.mockResolvedValue(mockElastigroups);

      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      const logSpy = jest.spyOn(mockLogger, 'warn');

      await entityProvider.connect(connection);

      // Should still discover clusters and elastigroups
      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      
      expect(entities.some((e: any) => e.spec?.type === 'ocean-cluster')).toBe(true);
      expect(entities.some((e: any) => e.spec?.type === 'elastigroup')).toBe(true);
      expect(entities.some((e: any) => e.spec?.type === 'ocean-launch-spec')).toBe(false);

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to discover launch specs'),
        expect.any(Object)
      );
    });
  });

  describe('entity naming', () => {
    it('should generate safe entity names', async () => {
      const clustersWithSpecialChars = [
        {
          ...mockOceanClusters[0],
          name: 'cluster-with-CAPS_and.dots',
        },
        {
          ...mockOceanClusters[1],
          name: 'cluster@with#special$chars',
        },
      ];

      mockClient.getOceanClusters.mockResolvedValue(clustersWithSpecialChars);
      mockClient.getLaunchSpecs.mockResolvedValue([]);
      mockClient.getElastigroups.mockResolvedValue([]);

      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      await entityProvider.connect(connection);

      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      
      entities.forEach((entity: any) => {
        // Entity names should be lowercase and contain only allowed characters
        expect(entity.metadata.name).toMatch(/^[a-z0-9\-]+$/);
      });
    });

    it('should handle duplicate names', async () => {
      const duplicateClusters = [
        { ...mockOceanClusters[0], name: 'same-name' },
        { ...mockOceanClusters[1], name: 'same-name', id: 'o-different' },
      ];

      mockClient.getOceanClusters.mockResolvedValue(duplicateClusters);
      mockClient.getLaunchSpecs.mockResolvedValue([]);
      mockClient.getElastigroups.mockResolvedValue([]);

      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      await entityProvider.connect(connection);

      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      const clusterEntities = entities.filter((e: any) => e.spec?.type === 'ocean-cluster');
      
      expect(clusterEntities).toHaveLength(2);
      
      // Names should be unique
      const names = clusterEntities.map((e: any) => e.metadata.name);
      expect(new Set(names).size).toBe(2);
    });
  });

  describe('scheduling', () => {
    it('should create scheduled task runner', () => {
      expect(mockScheduler.createScheduledTaskRunner).toHaveBeenCalledWith({
        id: 'spot-ocean-entity-provider:default:refresh',
        frequency: { minutes: 30 },
        timeout: { minutes: 10 },
        initialDelay: undefined,
        fn: expect.any(Function),
      });
    });

    it('should use custom schedule configuration', () => {
      const customConfig = new ConfigReader({
        catalog: {
          providers: {
            spotOcean: {
              custom: {
                accountId: 'act-12345',
                token: 'test-token',
                schedule: {
                  frequency: { hours: 2 },
                  timeout: { minutes: 30 },
                  initialDelay: { seconds: 60 },
                },
              },
            },
          },
        },
      });

      SpotOceanEntityProvider.fromConfig(customConfig, {
        logger: mockLogger,
        scheduler: mockScheduler,
        id: 'custom',
      });

      expect(mockScheduler.createScheduledTaskRunner).toHaveBeenCalledWith({
        id: 'spot-ocean-entity-provider:custom:refresh',
        frequency: { hours: 2 },
        timeout: { minutes: 30 },
        initialDelay: { seconds: 60 },
        fn: expect.any(Function),
      });
    });

    it('should handle missing schedule configuration', () => {
      const noScheduleConfig = new ConfigReader({
        catalog: {
          providers: {
            spotOcean: {
              manual: {
                accountId: 'act-12345',
                token: 'test-token',
              },
            },
          },
        },
      });

      const provider = SpotOceanEntityProvider.fromConfig(noScheduleConfig, {
        logger: mockLogger,
        scheduler: mockScheduler,
        id: 'manual',
      });

      // Should not create a task runner when no schedule is provided
      expect(mockScheduler.createScheduledTaskRunner).not.toHaveBeenCalled();
    });
  });

  describe('entity relationships', () => {
    beforeEach(() => {
      mockClient.getOceanClusters.mockResolvedValue(mockOceanClusters);
      mockClient.getLaunchSpecs.mockResolvedValue(mockLaunchSpecs);
      mockClient.getElastigroups.mockResolvedValue(mockElastigroups);
    });

    it('should establish launch spec to cluster relationships', async () => {
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      await entityProvider.connect(connection);

      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      const launchSpecEntities = entities.filter((e: any) => e.spec?.type === 'ocean-launch-spec');
      
      launchSpecEntities.forEach((launchSpec: any) => {
        expect(launchSpec.spec.dependsOn).toContain('resource:ocean-cluster-production-cluster');
        expect(launchSpec.metadata.annotations['spot.io/ocean-cluster-id']).toBe('o-12345');
      });
    });

    it('should handle launch specs for non-existent clusters', async () => {
      const orphanLaunchSpec = {
        ...mockLaunchSpecs[0],
        id: 'ols-orphan',
        name: 'orphan-spec',
        oceanId: 'o-nonexistent',
      };

      mockClient.getLaunchSpecs.mockResolvedValue([orphanLaunchSpec]);

      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      const logSpy = jest.spyOn(mockLogger, 'warn');

      await entityProvider.connect(connection);

      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      const launchSpecEntities = entities.filter((e: any) => e.spec?.type === 'ocean-launch-spec');
      
      // Should still create the entity but log a warning
      expect(launchSpecEntities).toHaveLength(1);
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Launch spec references non-existent cluster'),
        expect.objectContaining({
          launchSpecId: 'ols-orphan',
          oceanId: 'o-nonexistent',
        })
      );
    });
  });

  describe('entity updates', () => {
    it('should detect and apply entity changes', async () => {
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      // Initial discovery
      await entityProvider.connect(connection);
      
      // Modify cluster data
      const updatedClusters = [
        {
          ...mockOceanClusters[0],
          capacity: { ...mockOceanClusters[0].capacity, target: 15 },
          updatedAt: '2023-07-01T00:00:00Z',
        },
        mockOceanClusters[1],
      ];
      
      mockClient.getOceanClusters.mockResolvedValue(updatedClusters);

      // Trigger refresh
      await (entityProvider as any).refresh();

      expect(connection.applyMutation).toHaveBeenCalledTimes(2);
      
      const secondMutation = connection.applyMutation.mock.calls[1][0];
      const updatedEntity = secondMutation.entities.find((e: any) => 
        e.metadata.annotations['spot.io/ocean-cluster-id'] === 'o-12345'
      );
      
      expect(updatedEntity.metadata.annotations['spot.io/updated-at']).toBe('2023-07-01T00:00:00Z');
    });

    it('should handle entity deletions', async () => {
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      // Initial discovery with 2 clusters
      await entityProvider.connect(connection);
      
      // Remove one cluster
      mockClient.getOceanClusters.mockResolvedValue([mockOceanClusters[0]]);

      // Trigger refresh
      await (entityProvider as any).refresh();

      const secondMutation = connection.applyMutation.mock.calls[1][0];
      const clusterEntities = secondMutation.entities.filter((e: any) => e.spec?.type === 'ocean-cluster');
      
      expect(clusterEntities).toHaveLength(1);
      expect(clusterEntities[0].metadata.annotations['spot.io/ocean-cluster-id']).toBe('o-12345');
    });
  });

  describe('error handling and resilience', () => {
    it('should continue operation after temporary failures', async () => {
      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      // First call fails
      mockClient.getOceanClusters.mockRejectedValueOnce(new Error('Temporary API error'));
      mockClient.getLaunchSpecs.mockResolvedValue([]);
      mockClient.getElastigroups.mockResolvedValue([]);

      await expect(entityProvider.connect(connection)).rejects.toThrow('Temporary API error');

      // Second call succeeds
      mockClient.getOceanClusters.mockResolvedValue(mockOceanClusters);

      await (entityProvider as any).refresh();

      expect(connection.applyMutation).toHaveBeenCalled();
    });

    it('should handle invalid data gracefully', async () => {
      const invalidClusters = [
        {
          // Missing required fields
          id: 'o-invalid',
          // name missing
          region: 'us-east-1',
        },
        null,
        undefined,
      ];

      mockClient.getOceanClusters.mockResolvedValue(invalidClusters as any);
      mockClient.getLaunchSpecs.mockResolvedValue([]);
      mockClient.getElastigroups.mockResolvedValue([]);

      const connection = {
        applyMutation: jest.fn(),
        refresh: jest.fn(),
      };

      const logSpy = jest.spyOn(mockLogger, 'warn');

      await entityProvider.connect(connection);

      // Should filter out invalid entries
      const mutation = connection.applyMutation.mock.calls[0][0];
      const entities = mutation.entities;
      
      expect(entities.length).toBe(0);
      expect(logSpy).toHaveBeenCalled();
    });
  });
});