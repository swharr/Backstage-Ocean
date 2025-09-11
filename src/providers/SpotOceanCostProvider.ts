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
import { SpotOceanClient, CostAttribution, TeamCostSummary, ServiceCostSummary } from '../client/SpotOceanClient';
import * as winston from 'winston';

export class SpotOceanCostProvider implements EntityProvider {
  private readonly providerId: string;
  private readonly client: SpotOceanClient;
  private readonly logger: LoggerService;
  private readonly costPeriodDays: number;
  private scheduleFn?: () => Promise<void>;
  private connection?: EntityProviderConnection;

  static fromConfig(
    config: Config,
    options: {
      discovery: DiscoveryService;
      logger: LoggerService;
      schedule?: SchedulerServiceTaskRunner;
      scheduler?: SchedulerService;
    },
  ): SpotOceanCostProvider {
    const providerId = config.getString('id');
    const baseUrl = config.getString('baseUrl');
    const accountId = config.getString('accountId');
    const token = config.getString('token');
    const costPeriodDays = config.getOptionalNumber('costPeriodDays') || 30;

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

    const provider = new SpotOceanCostProvider(
      providerId,
      client,
      options.logger,
      costPeriodDays,
    );

    if (options.schedule) {
      provider.scheduleFn = async () => {
        await options.schedule!.run({
          id: `spot-ocean-cost-provider-refresh-${providerId}`,
          fn: async () => {
            await provider.refresh();
          },
        });
      };
    }

    return provider;
  }

  private constructor(
    providerId: string,
    client: SpotOceanClient,
    logger: LoggerService,
    costPeriodDays: number,
  ) {
    this.providerId = providerId;
    this.client = client;
    this.logger = logger;
    this.costPeriodDays = costPeriodDays;
  }

  getProviderName(): string {
    return `spot-ocean-cost-provider:${this.providerId}`;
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

    this.logger.info('Refreshing Spot Ocean cost entities');

    const entities: Entity[] = [];

    try {
      const endDate = new Date();
      const startDate = new Date(endDate);
      startDate.setDate(startDate.getDate() - this.costPeriodDays);

      const costData = await this.client.getCostAttribution({
        startDate: startDate.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0],
      });

      for (const cost of costData) {
        entities.push(this.costToEntity(cost));
      }

      const teamSummaries = await this.client.getTeamCostSummary({
        startDate: startDate.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0],
      });

      for (const teamSummary of teamSummaries) {
        entities.push(this.teamCostToEntity(teamSummary));
      }

      const serviceSummaries = await this.client.getServiceCostSummary({
        startDate: startDate.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0],
      });

      for (const serviceSummary of serviceSummaries) {
        entities.push(this.serviceCostToEntity(serviceSummary));
      }

      await this.connection.applyMutation({
        type: 'full',
        entities: entities.map(entity => ({
          entity,
          locationKey: this.getProviderName(),
        })),
      });

      this.logger.info(`Applied ${entities.length} cost entities from Spot Ocean`);
    } catch (error) {
      this.logger.error('Failed to refresh Spot Ocean cost entities', error as Error);
      throw error;
    }
  }

  private costToEntity(cost: CostAttribution): ResourceEntity {
    const entityName = `${cost.resourceType}-${cost.resourceId}-cost`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    
    return {
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Resource',
      metadata: {
        name: entityName,
        title: `Cost: ${cost.resourceName}`,
        description: `Cost attribution for ${cost.resourceType} ${cost.resourceName} ($${cost.costs.total.toFixed(2)} ${cost.currency})`,
        annotations: {
          [ANNOTATION_LOCATION]: `spot-ocean:cost:${cost.resourceId}`,
          [ANNOTATION_ORIGIN_LOCATION]: `spot-ocean:cost:${cost.resourceId}`,
          'spot.io/resource-id': cost.resourceId,
          'spot.io/resource-type': cost.resourceType,
          'spot.io/resource-name': cost.resourceName,
          'spot.io/total-cost': cost.costs.total.toString(),
          'spot.io/currency': cost.currency,
          'spot.io/period-start': cost.period.start,
          'spot.io/period-end': cost.period.end,
          'spot.io/compute-cost': cost.costs.compute.toString(),
          'spot.io/storage-cost': cost.costs.storage.toString(),
          'spot.io/network-cost': cost.costs.network.toString(),
          ...(cost.usageMetrics.spotSavings && {
            'spot.io/spot-savings': cost.usageMetrics.spotSavings.toString(),
          }),
          ...(cost.usageMetrics.spotSavingsPercentage && {
            'spot.io/spot-savings-percentage': cost.usageMetrics.spotSavingsPercentage.toString(),
          }),
          ...(cost.team && { 'spot.io/team': cost.team }),
          ...(cost.service && { 'spot.io/service': cost.service }),
          ...(cost.environment && { 'spot.io/environment': cost.environment }),
        },
        labels: {
          'spot-cost-attribution': 'true',
          'resource-type': cost.resourceType,
          ...(cost.team && { team: cost.team }),
          ...(cost.service && { service: cost.service }),
          ...(cost.environment && { environment: cost.environment }),
        },
        tags: [
          'spot-ocean',
          'cost',
          cost.resourceType,
          ...(cost.team ? [cost.team] : []),
          ...(cost.service ? [cost.service] : []),
          ...(cost.environment ? [cost.environment] : []),
        ],
      },
      spec: {
        type: 'spot-cost-attribution',
        owner: cost.team || 'infrastructure',
        system: 'spot-ocean',
        dependsOn: [`resource:default/${cost.resourceType}-${cost.resourceId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-')],
      },
    };
  }

  private teamCostToEntity(teamSummary: TeamCostSummary): ResourceEntity {
    const entityName = `team-${teamSummary.team}-cost-summary`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    
    return {
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Resource',
      metadata: {
        name: entityName,
        title: `Team Cost: ${teamSummary.team}`,
        description: `Cost summary for team ${teamSummary.team} ($${teamSummary.totalCost.toFixed(2)} ${teamSummary.currency})`,
        annotations: {
          [ANNOTATION_LOCATION]: `spot-ocean:team-cost:${teamSummary.team}`,
          [ANNOTATION_ORIGIN_LOCATION]: `spot-ocean:team-cost:${teamSummary.team}`,
          'spot.io/team': teamSummary.team,
          'spot.io/total-cost': teamSummary.totalCost.toString(),
          'spot.io/currency': teamSummary.currency,
          'spot.io/period-start': teamSummary.period.start,
          'spot.io/period-end': teamSummary.period.end,
          'spot.io/compute-cost': teamSummary.breakdown.compute.toString(),
          'spot.io/storage-cost': teamSummary.breakdown.storage.toString(),
          'spot.io/network-cost': teamSummary.breakdown.network.toString(),
          'spot.io/resource-count': teamSummary.resources.length.toString(),
        },
        labels: {
          'spot-team-cost-summary': 'true',
          team: teamSummary.team,
        },
        tags: [
          'spot-ocean',
          'cost-summary',
          'team',
          teamSummary.team,
        ],
      },
      spec: {
        type: 'spot-team-cost-summary',
        owner: teamSummary.team,
        system: 'spot-ocean',
        dependsOn: teamSummary.resources.map(r => 
          `resource:default/${r.resourceType}-${r.resourceId}-cost`.toLowerCase().replace(/[^a-z0-9-]/g, '-')
        ),
      },
    };
  }

  private serviceCostToEntity(serviceSummary: ServiceCostSummary): ResourceEntity {
    const entityName = `service-${serviceSummary.service}-cost-summary`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    
    return {
      apiVersion: 'backstage.io/v1alpha1',
      kind: 'Resource',
      metadata: {
        name: entityName,
        title: `Service Cost: ${serviceSummary.service}`,
        description: `Cost summary for service ${serviceSummary.service} ($${serviceSummary.totalCost.toFixed(2)} ${serviceSummary.currency})`,
        annotations: {
          [ANNOTATION_LOCATION]: `spot-ocean:service-cost:${serviceSummary.service}`,
          [ANNOTATION_ORIGIN_LOCATION]: `spot-ocean:service-cost:${serviceSummary.service}`,
          'spot.io/service': serviceSummary.service,
          'spot.io/total-cost': serviceSummary.totalCost.toString(),
          'spot.io/currency': serviceSummary.currency,
          'spot.io/period-start': serviceSummary.period.start,
          'spot.io/period-end': serviceSummary.period.end,
          'spot.io/compute-cost': serviceSummary.breakdown.compute.toString(),
          'spot.io/storage-cost': serviceSummary.breakdown.storage.toString(),
          'spot.io/network-cost': serviceSummary.breakdown.network.toString(),
          'spot.io/resource-count': serviceSummary.resources.length.toString(),
          'spot.io/teams': serviceSummary.teams.join(','),
        },
        labels: {
          'spot-service-cost-summary': 'true',
          service: serviceSummary.service,
          ...(serviceSummary.teams.length === 1 && { team: serviceSummary.teams[0] }),
        },
        tags: [
          'spot-ocean',
          'cost-summary',
          'service',
          serviceSummary.service,
          ...serviceSummary.teams,
        ],
      },
      spec: {
        type: 'spot-service-cost-summary',
        owner: serviceSummary.teams.length === 1 ? serviceSummary.teams[0] : 'infrastructure',
        system: 'spot-ocean',
        dependsOn: serviceSummary.resources.map(r => 
          `resource:default/${r.resourceType}-${r.resourceId}-cost`.toLowerCase().replace(/[^a-z0-9-]/g, '-')
        ),
      },
    };
  }
}