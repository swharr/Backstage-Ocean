import {
  EntityProvider,
  EntityProviderConnection,
} from '@backstage/plugin-catalog-node';
import {
  DiscoveryService,
  LoggerService,
  SchedulerService,
  SchedulerServiceTaskRunner,
} from '@backstage/backend-plugin-api';
import { Config } from '@backstage/config';
import {
  Entity,
  ResourceEntity,
  ANNOTATION_LOCATION,
  ANNOTATION_ORIGIN_LOCATION,
} from '@backstage/catalog-model';
import { SpotOceanClient, OceanCluster, LaunchSpec, ElastigroupConfig } from '../client/SpotOceanClient';
import * as winston from 'winston';

export class SpotOceanEntityProvider implements EntityProvider {
  private readonly providerId: string;
  private readonly client: SpotOceanClient;
  private readonly logger: LoggerService;
  private readonly scheduleFn?: () => Promise<void>;
  private connection?: EntityProviderConnection;

  static fromConfig(
    config: Config,
    options: {
      discovery: DiscoveryService;
      logger: LoggerService;
      schedule?: SchedulerServiceTaskRunner;
      scheduler?: SchedulerService;
    },
  ): SpotOceanEntityProvider {
    const providerId = config.getString('catalog.providers.spotOcean.id');
    const baseUrl = config.getString('catalog.providers.spotOcean.baseUrl');
    const accountId = config.getString('catalog.providers.spotOcean.accountId');
    const token = config.getString('catalog.providers.spotOcean.token');

    const winstonLogger = winston.createLogger({
      level: 'info',
      format: winston.format.json(),
      transports: [
        new winston.transports.Console({
          format: winston.format.simple(),
        }),
      ],
    });

    const client = new SpotOceanClient(
      { baseUrl, accountId, token },
      winstonLogger,
    );

    const provider = new SpotOceanEntityProvider(
      providerId,
      client,
      options.logger,
    );

    if (options.scheduler && options.schedule) {
      provider.scheduleFn = async () => {
        await options.scheduler!.scheduleTask({
          id: `spot-ocean-provider-refresh-${providerId}`,
          fn: async () => {
            await provider.refresh();
          },
          frequency: options.schedule!.frequency,
          timeout: options.schedule!.timeout,
          initialDelay: options.schedule!.initialDelay,
        });
      };
    }

    return provider;
  }

  private constructor(
    providerId: string,
    client: SpotOceanClient,
    logger: LoggerService,
  ) {
    this.providerId = providerId;
    this.client = client;
    this.logger = logger;
  }

  getProviderName(): string {
    return `spot-ocean-provider:${this.providerId}`;
  }

  async connect(connection: EntityProviderConnection): Promise<void> {
    this.connection = connection;
    if (this.scheduleFn) {
      await this.scheduleFn();
    }
  }

  async refresh(): Promise<void> {
    if (!this.connection) {
      throw new Error('Not connected');
    }

    this.logger.info('Refreshing Spot Ocean entities');

    const entities: Entity[] = [];

    try {
      const clusters = await this.client.getOceanClusters();
      for (const cluster of clusters) {
        entities.push(this.clusterToEntity(cluster));
        
        const launchSpecs = await this.client.getLaunchSpecs(cluster.id);
        for (const spec of launchSpecs) {
          entities.push(this.launchSpecToEntity(spec, cluster));
        }
      }

      const elastigroups = await this.client.getElastigroups();
      for (const group of elastigroups) {
        entities.push(this.elastigroupToEntity(group));
      }

      await this.connection.applyMutation({
        type: 'full',
        entities: entities.map(entity => ({
          entity,
          locationKey: this.getProviderName(),
        })),
      });

      this.logger.info(`Applied ${entities.length} entities from Spot Ocean`);
    } catch (error) {
      this.logger.error('Failed to refresh Spot Ocean entities', error);
      throw error;
    }
  }

  private clusterToEntity(cluster: OceanCluster): ResourceEntity {
    return {
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Resource',
      metadata: {
        name: cluster.name.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        title: cluster.name,
        description: `Spot Ocean Cluster ${cluster.name} in ${cluster.region}`,
        annotations: {
          [ANNOTATION_LOCATION]: `spot-ocean:cluster:${cluster.id}`,
          [ANNOTATION_ORIGIN_LOCATION]: `spot-ocean:cluster:${cluster.id}`,
          'spot.io/cluster-id': cluster.id,
          'spot.io/controller-cluster-id': cluster.controllerClusterId,
          'spot.io/region': cluster.region,
        },
        labels: {
          'spot-ocean-cluster': 'true',
          'region': cluster.region,
        },
        tags: [
          'spot-ocean',
          'kubernetes',
          cluster.region,
        ],
      },
      spec: {
        type: 'spot-ocean-cluster',
        owner: 'infrastructure',
        lifecycle: 'production',
        system: 'spot-ocean',
        providesApis: [],
        dependsOn: [],
      },
    };
  }

  private launchSpecToEntity(spec: LaunchSpec, cluster: OceanCluster): ResourceEntity {
    const labels = spec.labels?.reduce((acc, label) => {
      acc[label.key] = label.value;
      return acc;
    }, {} as Record<string, string>) || {};

    return {
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Resource',
      metadata: {
        name: spec.name.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        title: spec.name,
        description: `Launch Spec ${spec.name} for Ocean Cluster ${cluster.name}`,
        annotations: {
          [ANNOTATION_LOCATION]: `spot-ocean:launch-spec:${spec.id}`,
          [ANNOTATION_ORIGIN_LOCATION]: `spot-ocean:launch-spec:${spec.id}`,
          'spot.io/launch-spec-id': spec.id,
          'spot.io/ocean-id': spec.oceanId,
          'spot.io/cluster-name': cluster.name,
        },
        labels: {
          ...labels,
          'spot-ocean-launch-spec': 'true',
        },
        tags: [
          'spot-ocean',
          'launch-spec',
          cluster.region,
        ],
      },
      spec: {
        type: 'spot-ocean-launch-spec',
        owner: 'infrastructure',
        lifecycle: 'production',
        system: 'spot-ocean',
        providesApis: [],
        dependsOn: [`resource:default/${cluster.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`],
      },
    };
  }

  private elastigroupToEntity(group: ElastigroupConfig): ResourceEntity {
    return {
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Resource',
      metadata: {
        name: group.name.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        title: group.name,
        description: group.description || `Elastigroup ${group.name} in ${group.region}`,
        annotations: {
          [ANNOTATION_LOCATION]: `spot-ocean:elastigroup:${group.id}`,
          [ANNOTATION_ORIGIN_LOCATION]: `spot-ocean:elastigroup:${group.id}`,
          'spot.io/elastigroup-id': group.id,
          'spot.io/region': group.region,
        },
        labels: {
          'spot-elastigroup': 'true',
          'region': group.region,
        },
        tags: [
          'spot-ocean',
          'elastigroup',
          group.region,
        ],
      },
      spec: {
        type: 'spot-elastigroup',
        owner: 'infrastructure',
        lifecycle: 'production',
        system: 'spot-ocean',
        providesApis: [],
        dependsOn: [],
      },
    };
  }
}