import axios, { AxiosInstance } from 'axios';
import { Logger } from 'winston';

export interface SpotOceanConfig {
  baseUrl: string;
  accountId: string;
  token: string;
}

export interface OceanCluster {
  id: string;
  name: string;
  controllerClusterId: string;
  region: string;
  createdAt: string;
  updatedAt: string;
  capacity?: {
    minimum: number;
    maximum: number;
    target: number;
  };
  compute?: {
    instanceTypes?: {
      whitelist?: string[];
      blacklist?: string[];
    };
    launchSpecification?: {
      imageId?: string;
      keyPair?: string;
      userData?: string;
      securityGroupIds?: string[];
      iamInstanceProfile?: {
        arn?: string;
        name?: string;
      };
    };
  };
  strategy?: {
    spotPercentage?: number;
    fallbackToOd?: boolean;
    utilizeReservedInstances?: boolean;
  };
  autoScaler?: {
    isEnabled?: boolean;
    isAutoConfig?: boolean;
    cooldown?: number;
    resourceLimits?: {
      maxVCpu?: number;
      maxMemoryGib?: number;
    };
  };
}

export interface LaunchSpec {
  id: string;
  name: string;
  oceanId: string;
  imageId?: string;
  userData?: string;
  labels?: Array<{ key: string; value: string }>;
  taints?: Array<{ key: string; value: string; effect: string }>;
  instanceTypes?: string[];
  rootVolumeSize?: number;
  autoScale?: {
    headrooms?: Array<{
      cpuPerUnit?: number;
      memoryPerUnit?: number;
      gpuPerUnit?: number;
      numOfUnits?: number;
    }>;
  };
}

export interface ElastigroupConfig {
  id: string;
  name: string;
  description?: string;
  region: string;
  capacity: {
    target: number;
    minimum: number;
    maximum: number;
  };
  strategy: {
    risk?: number;
    onDemandCount?: number;
    availabilityVsCost?: string;
  };
  compute: {
    instanceTypes: {
      ondemand: string;
      spot: string[];
    };
    availabilityZones: Array<{
      name: string;
      subnetIds?: string[];
    }>;
  };
}

export interface CostAttribution {
  resourceId: string;
  resourceType: 'ocean-cluster' | 'elastigroup' | 'launch-spec';
  resourceName: string;
  period: {
    start: string;
    end: string;
  };
  costs: {
    compute: number;
    storage: number;
    network: number;
    total: number;
  };
  currency: string;
  usageMetrics: {
    cpuHours?: number;
    memoryGbHours?: number;
    instanceHours?: number;
    spotSavings?: number;
    spotSavingsPercentage?: number;
  };
  tags?: Record<string, string>;
  team?: string;
  service?: string;
  environment?: string;
}

export interface TeamCostSummary {
  team: string;
  period: {
    start: string;
    end: string;
  };
  totalCost: number;
  currency: string;
  resources: Array<{
    resourceId: string;
    resourceName: string;
    resourceType: string;
    cost: number;
    spotSavings?: number;
  }>;
  breakdown: {
    compute: number;
    storage: number;
    network: number;
  };
}

export interface ServiceCostSummary {
  service: string;
  period: {
    start: string;
    end: string;
  };
  totalCost: number;
  currency: string;
  resources: Array<{
    resourceId: string;
    resourceName: string;
    resourceType: string;
    cost: number;
    spotSavings?: number;
  }>;
  breakdown: {
    compute: number;
    storage: number;
    network: number;
  };
  teams: string[];
}

export class SpotOceanClient {
  private client: AxiosInstance;
  private logger: Logger;

  constructor(config: SpotOceanConfig, logger: Logger) {
    this.logger = logger;
    this.client = axios.create({
      baseURL: config.baseUrl,
      headers: {
        'Authorization': `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      params: {
        accountId: config.accountId,
      },
    });
  }

  async getOceanClusters(): Promise<OceanCluster[]> {
    try {
      const response = await this.client.get('/ocean/aws/k8s/cluster');
      return response.data.response?.items || [];
    } catch (error) {
      this.logger.error('Failed to fetch Ocean clusters', error);
      throw error;
    }
  }

  async getOceanCluster(clusterId: string): Promise<OceanCluster | null> {
    try {
      const response = await this.client.get(`/ocean/aws/k8s/cluster/${clusterId}`);
      return response.data.response?.items?.[0] || null;
    } catch (error) {
      this.logger.error(`Failed to fetch Ocean cluster ${clusterId}`, error);
      throw error;
    }
  }

  async getLaunchSpecs(oceanId: string): Promise<LaunchSpec[]> {
    try {
      const response = await this.client.get('/ocean/aws/k8s/launchSpec', {
        params: {
          oceanId,
        },
      });
      return response.data.response?.items || [];
    } catch (error) {
      this.logger.error(`Failed to fetch launch specs for Ocean ${oceanId}`, error);
      throw error;
    }
  }

  async getElastigroups(): Promise<ElastigroupConfig[]> {
    try {
      const response = await this.client.get('/aws/ec2/group');
      return response.data.response?.items || [];
    } catch (error) {
      this.logger.error('Failed to fetch Elastigroups', error);
      throw error;
    }
  }

  async getElastigroup(groupId: string): Promise<ElastigroupConfig | null> {
    try {
      const response = await this.client.get(`/aws/ec2/group/${groupId}`);
      return response.data.response?.items?.[0] || null;
    } catch (error) {
      this.logger.error(`Failed to fetch Elastigroup ${groupId}`, error);
      throw error;
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.client.get('/ocean/aws/k8s/cluster');
      return true;
    } catch (error) {
      this.logger.error('Failed to test Spot Ocean connection', error);
      return false;
    }
  }

  async getCostAttribution(options: {
    startDate: string;
    endDate: string;
    resourceIds?: string[];
    resourceTypes?: Array<'ocean-cluster' | 'elastigroup' | 'launch-spec'>;
    groupBy?: 'resource' | 'team' | 'service';
  }): Promise<CostAttribution[]> {
    try {
      const params: any = {
        fromDate: options.startDate,
        toDate: options.endDate,
      };

      if (options.resourceIds?.length) {
        params.resourceIds = options.resourceIds.join(',');
      }

      if (options.resourceTypes?.length) {
        params.resourceTypes = options.resourceTypes.join(',');
      }

      if (options.groupBy) {
        params.groupBy = options.groupBy;
      }

      const response = await this.client.get('/costs/analysis', { params });
      
      return this.transformCostData(response.data.response?.items || []);
    } catch (error) {
      this.logger.error('Failed to fetch cost attribution data', error);
      throw error;
    }
  }

  async getTeamCostSummary(options: {
    startDate: string;
    endDate: string;
    teams?: string[];
  }): Promise<TeamCostSummary[]> {
    try {
      const costData = await this.getCostAttribution({
        startDate: options.startDate,
        endDate: options.endDate,
        groupBy: 'team'
      });

      return this.aggregateCostsByTeam(costData, options.teams);
    } catch (error) {
      this.logger.error('Failed to fetch team cost summary', error);
      throw error;
    }
  }

  async getServiceCostSummary(options: {
    startDate: string;
    endDate: string;
    services?: string[];
  }): Promise<ServiceCostSummary[]> {
    try {
      const costData = await this.getCostAttribution({
        startDate: options.startDate,
        endDate: options.endDate,
        groupBy: 'service'
      });

      return this.aggregateCostsByService(costData, options.services);
    } catch (error) {
      this.logger.error('Failed to fetch service cost summary', error);
      throw error;
    }
  }

  private transformCostData(rawCostData: any[]): CostAttribution[] {
    return rawCostData.map(item => ({
      resourceId: item.resourceId,
      resourceType: this.mapResourceType(item.resourceType),
      resourceName: item.resourceName || item.name || `Resource ${item.resourceId}`,
      period: {
        start: item.period?.start || item.fromDate,
        end: item.period?.end || item.toDate,
      },
      costs: {
        compute: item.costs?.compute || item.computeCost || 0,
        storage: item.costs?.storage || item.storageCost || 0,
        network: item.costs?.network || item.networkCost || 0,
        total: item.totalCost || 0,
      },
      currency: item.currency || 'USD',
      usageMetrics: {
        cpuHours: item.usage?.cpuHours,
        memoryGbHours: item.usage?.memoryGbHours,
        instanceHours: item.usage?.instanceHours,
        spotSavings: item.savings?.spotSavings,
        spotSavingsPercentage: item.savings?.spotSavingsPercentage,
      },
      tags: item.tags || {},
      team: this.extractTeamFromTags(item.tags),
      service: this.extractServiceFromTags(item.tags),
      environment: this.extractEnvironmentFromTags(item.tags),
    }));
  }

  private mapResourceType(rawType: string): 'ocean-cluster' | 'elastigroup' | 'launch-spec' {
    switch (rawType?.toLowerCase()) {
      case 'ocean':
      case 'ocean-cluster':
      case 'k8s-cluster':
        return 'ocean-cluster';
      case 'elastigroup':
      case 'asg':
        return 'elastigroup';
      case 'launch-spec':
      case 'launchspec':
        return 'launch-spec';
      default:
        return 'elastigroup';
    }
  }

  private extractTeamFromTags(tags: Record<string, string> = {}): string | undefined {
    return tags.Team || tags.team || tags.Owner || tags.owner || tags['cost-center'];
  }

  private extractServiceFromTags(tags: Record<string, string> = {}): string | undefined {
    return tags.Service || tags.service || tags.Application || tags.application || tags.Component || tags.component;
  }

  private extractEnvironmentFromTags(tags: Record<string, string> = {}): string | undefined {
    return tags.Environment || tags.environment || tags.Env || tags.env || tags.Stage || tags.stage;
  }

  private aggregateCostsByTeam(costData: CostAttribution[], filterTeams?: string[]): TeamCostSummary[] {
    const teamMap = new Map<string, TeamCostSummary>();

    costData.forEach(cost => {
      const teamName = cost.team || 'Unknown';
      
      if (filterTeams && !filterTeams.includes(teamName)) {
        return;
      }

      if (!teamMap.has(teamName)) {
        teamMap.set(teamName, {
          team: teamName,
          period: cost.period,
          totalCost: 0,
          currency: cost.currency,
          resources: [],
          breakdown: {
            compute: 0,
            storage: 0,
            network: 0,
          },
        });
      }

      const teamSummary = teamMap.get(teamName)!;
      teamSummary.totalCost += cost.costs.total;
      teamSummary.breakdown.compute += cost.costs.compute;
      teamSummary.breakdown.storage += cost.costs.storage;
      teamSummary.breakdown.network += cost.costs.network;
      
      teamSummary.resources.push({
        resourceId: cost.resourceId,
        resourceName: cost.resourceName,
        resourceType: cost.resourceType,
        cost: cost.costs.total,
        spotSavings: cost.usageMetrics.spotSavings,
      });
    });

    return Array.from(teamMap.values());
  }

  private aggregateCostsByService(costData: CostAttribution[], filterServices?: string[]): ServiceCostSummary[] {
    const serviceMap = new Map<string, ServiceCostSummary>();

    costData.forEach(cost => {
      const serviceName = cost.service || 'Unknown';
      
      if (filterServices && !filterServices.includes(serviceName)) {
        return;
      }

      if (!serviceMap.has(serviceName)) {
        serviceMap.set(serviceName, {
          service: serviceName,
          period: cost.period,
          totalCost: 0,
          currency: cost.currency,
          resources: [],
          breakdown: {
            compute: 0,
            storage: 0,
            network: 0,
          },
          teams: [],
        });
      }

      const serviceSummary = serviceMap.get(serviceName)!;
      serviceSummary.totalCost += cost.costs.total;
      serviceSummary.breakdown.compute += cost.costs.compute;
      serviceSummary.breakdown.storage += cost.costs.storage;
      serviceSummary.breakdown.network += cost.costs.network;
      
      serviceSummary.resources.push({
        resourceId: cost.resourceId,
        resourceName: cost.resourceName,
        resourceType: cost.resourceType,
        cost: cost.costs.total,
        spotSavings: cost.usageMetrics.spotSavings,
      });

      if (cost.team && !serviceSummary.teams.includes(cost.team)) {
        serviceSummary.teams.push(cost.team);
      }
    });

    return Array.from(serviceMap.values());
  }
}