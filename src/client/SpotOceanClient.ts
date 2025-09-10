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
}