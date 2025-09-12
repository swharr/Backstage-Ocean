import { SpotOceanEntityProvider } from '../src/providers/SpotOceanEntityProvider';
import { mockServices } from '@backstage/backend-test-utils';
import { ConfigReader } from '@backstage/config';
import { EntityProviderConnection } from '@backstage/plugin-catalog-node';
import { setupServer } from 'msw/node';
import { rest } from 'msw';
import { registerMswTestHooks } from '@backstage/backend-test-utils';

jest.mock('../src/client/SpotOceanClient');

describe('SpotOceanEntityProvider', () => {
  let entityProvider: SpotOceanEntityProvider;
  let mockConnection: jest.Mocked<EntityProviderConnection>;
  const worker = setupServer();
  
  registerMswTestHooks(worker);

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
    mockConnection = {
      applyMutation: jest.fn(),
      refresh: jest.fn(),
    } as any;

    const config = new ConfigReader({
      id: 'default',
      baseUrl: 'https://api.spotinst.io',
      accountId: 'act-12345',
      token: 'test-token',
      schedule: {
        frequency: { minutes: 30 },
        timeout: { minutes: 10 },
      },
    });

    entityProvider = SpotOceanEntityProvider.fromConfig(config, {
      discovery: mockServices.discovery.mock(),
      logger: mockServices.logger.mock(),
      scheduler: mockServices.scheduler.mock(),
    });

    // Setup MSW handlers for Spot API
    worker.use(
      rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
        return res(
          ctx.json({
            response: {
              items: mockOceanClusters,
            },
          })
        );
      }),
      rest.get('https://api.spotinst.io/ocean/aws/k8s/launchSpec', (req, res, ctx) => {
        const oceanId = req.url.searchParams.get('oceanId');
        if (oceanId === 'o-12345') {
          return res(
            ctx.json({
              response: {
                items: mockLaunchSpecs,
              },
            })
          );
        }
        return res(
          ctx.json({
            response: {
              items: [],
            },
          })
        );
      }),
      rest.get('https://api.spotinst.io/aws/ec2/group', (_req, res, ctx) => {
        return res(
          ctx.json({
            response: {
              items: mockElastigroups,
            },
          })
        );
      })
    );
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
        id: 'production',
        baseUrl: 'https://api.spotinst.io',
        accountId: 'act-prod',
        token: 'prod-token',
      });

      const prodProvider = SpotOceanEntityProvider.fromConfig(multiConfig, {
        discovery: mockServices.discovery.mock(),
        logger: mockServices.logger.mock(),
        scheduler: mockServices.scheduler.mock(),
      });

      expect(prodProvider.getProviderName()).toBe('SpotOceanEntityProvider:production');
    });

    it('should validate required configuration', () => {
      const invalidConfig = new ConfigReader({
        id: 'invalid',
        // Missing required fields
      });

      expect(() => {
        SpotOceanEntityProvider.fromConfig(invalidConfig, {
          discovery: mockServices.discovery.mock(),
          logger: mockServices.logger.mock(),
          scheduler: mockServices.scheduler.mock(),
        });
      }).toThrow();
    });
  });

  describe('entity discovery', () => {

    it('should discover Ocean cluster entities', async () => {
      await entityProvider.connect(mockConnection);

      expect(mockConnection.applyMutation).toHaveBeenCalled();
      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      const clusterEntities = entities.filter((e: any) => e.entity.spec?.type === 'ocean-cluster');
      
      expect(clusterEntities).toHaveLength(2);
      
      const prodCluster = clusterEntities.find((e: any) => e.entity.metadata.name === 'ocean-cluster-production-cluster');
      expect(prodCluster).toBeDefined();
      expect((prodCluster!.entity as any).metadata.annotations['spot.io/ocean-cluster-id']).toBe('o-12345');
      expect((prodCluster!.entity as any).metadata.annotations['spot.io/account-id']).toBe('act-12345');
      expect((prodCluster!.entity as any).metadata.annotations['spot.io/region']).toBe('us-east-1');
    });

    it('should discover Launch Spec entities', async () => {
      await entityProvider.connect(mockConnection);

      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      const launchSpecEntities = entities.filter((e: any) => e.entity.spec?.type === 'ocean-launch-spec');
      
      expect(launchSpecEntities).toHaveLength(2);
      
      const webAppSpec = launchSpecEntities.find((e: any) => e.entity.metadata.name === 'ocean-launch-spec-web-app-launch-spec');
      expect(webAppSpec).toBeDefined();
      expect((webAppSpec!.entity as any).metadata.annotations['spot.io/ocean-launch-spec-id']).toBe('ols-11111');
      expect((webAppSpec!.entity as any).metadata.annotations['spot.io/ocean-cluster-id']).toBe('o-12345');
      expect((webAppSpec!.entity as any).spec.dependsOn).toContain('resource:ocean-cluster-production-cluster');
    });

    it('should discover Elastigroup entities', async () => {
      await entityProvider.connect(mockConnection);

      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      const elastigroupEntities = entities.filter((e: any) => e.entity.spec?.type === 'elastigroup');
      
      expect(elastigroupEntities).toHaveLength(1);
      
      const elastigroup = elastigroupEntities[0];
      expect((elastigroup.entity as any).metadata.name).toBe('elastigroup-legacy-elastigroup');
      expect((elastigroup.entity as any).metadata.annotations['spot.io/elastigroup-id']).toBe('sig-33333');
      expect((elastigroup.entity as any).metadata.annotations['spot.io/region']).toBe('us-east-1');
    });

    it('should set appropriate entity metadata', async () => {
      await entityProvider.connect(mockConnection);

      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      
      entities.forEach((deferredEntity: any) => {
        const entity = deferredEntity.entity;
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
      // Override MSW handler to simulate API error
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
          return res(ctx.status(500), ctx.json({ error: 'API Error' }));
        })
      );
      
      await expect(entityProvider.connect(mockConnection)).rejects.toThrow();
    });

    it('should handle partial failures', async () => {
      // Override MSW handler to simulate launch spec API error
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/launchSpec', (_req, res, ctx) => {
          return res(ctx.status(500), ctx.json({ error: 'Launch spec API error' }));
        })
      );

      await entityProvider.connect(mockConnection);

      // Should still discover clusters and elastigroups
      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      
      expect(entities.some((e: any) => e.entity.spec?.type === 'ocean-cluster')).toBe(true);
      expect(entities.some((e: any) => e.entity.spec?.type === 'elastigroup')).toBe(true);
      expect(entities.some((e: any) => e.entity.spec?.type === 'ocean-launch-spec')).toBe(false);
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

      // Override MSW handlers for special character test
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: clustersWithSpecialChars,
              },
            })
          );
        }),
        rest.get('https://api.spotinst.io/ocean/aws/k8s/launchSpec', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: [],
              },
            })
          );
        }),
        rest.get('https://api.spotinst.io/aws/ec2/group', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: [],
              },
            })
          );
        })
      );

      await entityProvider.connect(mockConnection);

      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      
      entities.forEach((deferredEntity: any) => {
        // Entity names should be lowercase and contain only allowed characters
        expect((deferredEntity.entity as any).metadata.name).toMatch(/^[a-z0-9\-]+$/);
      });
    });

    it('should handle duplicate names', async () => {
      const duplicateClusters = [
        { ...mockOceanClusters[0], name: 'same-name' },
        { ...mockOceanClusters[1], name: 'same-name', id: 'o-different' },
      ];

      // Override MSW handlers for duplicate test
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: duplicateClusters,
              },
            })
          );
        }),
        rest.get('https://api.spotinst.io/ocean/aws/k8s/launchSpec', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: [],
              },
            })
          );
        }),
        rest.get('https://api.spotinst.io/aws/ec2/group', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: [],
              },
            })
          );
        })
      );

      await entityProvider.connect(mockConnection);

      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      const clusterEntities = entities.filter((e: any) => e.entity.spec?.type === 'ocean-cluster');
      
      expect(clusterEntities).toHaveLength(2);
      
      // Names should be unique
      const names = clusterEntities.map((e: any) => (e.entity as any).metadata.name);
      expect(new Set(names).size).toBe(2);
    });
  });

  describe('scheduling', () => {
    it('should create scheduled task runner', async () => {
      const mockScheduler = mockServices.scheduler.mock();
      SpotOceanEntityProvider.fromConfig(
        new ConfigReader({
          id: 'default',
          baseUrl: 'https://api.spotinst.io',
          accountId: 'act-12345',
          token: 'test-token',
          schedule: {
            frequency: { minutes: 30 },
            timeout: { minutes: 10 },
          },
        }),
        {
          discovery: mockServices.discovery.mock(),
          logger: mockServices.logger.mock(),
          scheduler: mockScheduler,
        }
      );
      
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
        id: 'custom',
        baseUrl: 'https://api.spotinst.io',
        accountId: 'act-12345',
        token: 'test-token',
        schedule: {
          frequency: { hours: 2 },
          timeout: { minutes: 30 },
          initialDelay: { seconds: 60 },
        },
      });

      const mockScheduler = mockServices.scheduler.mock();
      SpotOceanEntityProvider.fromConfig(customConfig, {
        discovery: mockServices.discovery.mock(),
        logger: mockServices.logger.mock(),
        scheduler: mockScheduler,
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
        id: 'manual',
        baseUrl: 'https://api.spotinst.io',
        accountId: 'act-12345',
        token: 'test-token',
      });

      const mockScheduler = mockServices.scheduler.mock();
      SpotOceanEntityProvider.fromConfig(noScheduleConfig, {
        discovery: mockServices.discovery.mock(),
        logger: mockServices.logger.mock(),
        scheduler: mockScheduler,
      });

      // Should not create a task runner when no schedule is provided
      expect(mockScheduler.createScheduledTaskRunner).not.toHaveBeenCalled();
    });
  });

  describe('entity relationships', () => {

    it('should establish launch spec to cluster relationships', async () => {
      await entityProvider.connect(mockConnection);

      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      const launchSpecEntities = entities.filter((e: any) => e.entity.spec?.type === 'ocean-launch-spec');
      
      launchSpecEntities.forEach((launchSpec: any) => {
        expect((launchSpec.entity as any).spec.dependsOn).toContain('resource:ocean-cluster-production-cluster');
        expect((launchSpec.entity as any).metadata.annotations['spot.io/ocean-cluster-id']).toBe('o-12345');
      });
    });

    it('should handle launch specs for non-existent clusters', async () => {
      const orphanLaunchSpec = {
        ...mockLaunchSpecs[0],
        id: 'ols-orphan',
        name: 'orphan-spec',
        oceanId: 'o-nonexistent',
      };

      // Override MSW handler to return orphan launch spec
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/launchSpec', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: [orphanLaunchSpec],
              },
            })
          );
        })
      );

      await entityProvider.connect(mockConnection);

      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      const launchSpecEntities = entities.filter((e: any) => e.entity.spec?.type === 'ocean-launch-spec');
      
      // Should still create the entity
      expect(launchSpecEntities).toHaveLength(1);
    });
  });

  describe('entity updates', () => {
    it('should detect and apply entity changes', async () => {
      // Initial discovery
      await entityProvider.connect(mockConnection);
      
      // Modify cluster data
      const updatedClusters = [
        {
          ...mockOceanClusters[0],
          capacity: { ...mockOceanClusters[0].capacity, target: 15 },
          updatedAt: '2023-07-01T00:00:00Z',
        },
        mockOceanClusters[1],
      ];
      
      // Override MSW handler with updated data
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: updatedClusters,
              },
            })
          );
        })
      );

      // Trigger refresh
      await (entityProvider as any).refresh();

      expect(mockConnection.applyMutation).toHaveBeenCalledTimes(2);
      
      const secondMutation = mockConnection.applyMutation.mock.calls[1][0];
      const entities = secondMutation.type === 'full' ? secondMutation.entities : secondMutation.added;
      const updatedEntity = entities.find((e: any) => 
(e.entity as any).metadata.annotations['spot.io/ocean-cluster-id'] === 'o-12345'
      );
      
      expect((updatedEntity!.entity as any).metadata.annotations['spot.io/updated-at']).toBe('2023-07-01T00:00:00Z');
    });

    it('should handle entity deletions', async () => {
      // Initial discovery with 2 clusters
      await entityProvider.connect(mockConnection);
      
      // Remove one cluster
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: [mockOceanClusters[0]],
              },
            })
          );
        })
      );

      // Trigger refresh
      await (entityProvider as any).refresh();

      const secondMutation = mockConnection.applyMutation.mock.calls[1][0];
      const entities = secondMutation.type === 'full' ? secondMutation.entities : secondMutation.added;
      const clusterEntities = entities.filter((e: any) => e.entity.spec?.type === 'ocean-cluster');
      
      expect(clusterEntities).toHaveLength(1);
      expect((clusterEntities[0].entity as any).metadata.annotations['spot.io/ocean-cluster-id']).toBe('o-12345');
    });
  });

  describe('error handling and resilience', () => {
    it('should continue operation after temporary failures', async () => {
      // First call fails
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
          return res.once(ctx.status(500), ctx.json({ error: 'Temporary API error' }));
        })
      );

      await expect(entityProvider.connect(mockConnection)).rejects.toThrow();

      // Second call succeeds
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: mockOceanClusters,
              },
            })
          );
        })
      );

      await (entityProvider as any).refresh();

      expect(mockConnection.applyMutation).toHaveBeenCalled();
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

      // Override MSW handlers to return invalid data
      worker.use(
        rest.get('https://api.spotinst.io/ocean/aws/k8s/cluster', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: invalidClusters,
              },
            })
          );
        }),
        rest.get('https://api.spotinst.io/ocean/aws/k8s/launchSpec', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: [],
              },
            })
          );
        }),
        rest.get('https://api.spotinst.io/aws/ec2/group', (_req, res, ctx) => {
          return res(
            ctx.json({
              response: {
                items: [],
              },
            })
          );
        })
      );

      await entityProvider.connect(mockConnection);

      // Should filter out invalid entries
      const mutation = mockConnection.applyMutation.mock.calls[0][0];
      const entities = mutation.type === 'full' ? mutation.entities : mutation.added;
      
      expect(entities.length).toBe(0);
    });
  });
});