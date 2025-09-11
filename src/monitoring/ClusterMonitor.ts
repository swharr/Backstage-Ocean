import { SpotOceanClient, OceanCluster } from '../client/SpotOceanClient';
import { Logger } from 'winston';

export interface ClusterMetrics {
  clusterId: string;
  clusterName: string;
  timestamp: Date;
  performance: {
    cpuUtilization: number;
    memoryUtilization: number;
    networkUtilization: number;
    diskUtilization: number;
  };
  capacity: {
    totalNodes: number;
    runningNodes: number;
    pendingNodes: number;
    failedNodes: number;
    totalCpu: number;
    totalMemory: number;
    allocatedCpu: number;
    allocatedMemory: number;
  };
  workloads: {
    totalPods: number;
    runningPods: number;
    pendingPods: number;
    failedPods: number;
    totalContainers: number;
  };
  health: {
    status: 'healthy' | 'warning' | 'critical' | 'unknown';
    issues: string[];
    lastHeartbeat: Date;
  };
  scaling: {
    scaleUpEvents: number;
    scaleDownEvents: number;
    lastScaleAction: Date;
    scalingEnabled: boolean;
  };
  costs: {
    hourlyRate: number;
    dailyCost: number;
    monthlyCost: number;
    spotSavings: number;
    spotSavingsPercentage: number;
  };
}

export interface HeadroomMetrics {
  clusterId: string;
  timestamp: Date;
  available: {
    cpu: number;
    memory: number;
    instances: number;
  };
  reserved: {
    cpu: number;
    memory: number;
    instances: number;
  };
  recommendations: {
    targetCpu: number;
    targetMemory: number;
    targetInstances: number;
    reasoning: string[];
  };
  efficiency: {
    utilizationScore: number;
    rightsizingScore: number;
    costEfficiencyScore: number;
  };
}

export interface ClusterRecommendation {
  id: string;
  clusterId: string;
  type: 'cost-optimization' | 'performance-improvement' | 'capacity-adjustment' | 'security-enhancement';
  priority: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  impact: {
    costSavings?: {
      monthly: number;
      percentage: number;
    };
    performanceImprovement?: {
      metric: string;
      improvement: string;
    };
    riskReduction?: {
      area: string;
      impact: string;
    };
  };
  recommendation: {
    action: string;
    currentConfig: any;
    recommendedConfig: any;
    steps: string[];
  };
  metadata: {
    confidence: number;
    effort: 'low' | 'medium' | 'high';
    reversible: boolean;
    automatable: boolean;
    created: Date;
    validUntil: Date;
  };
  approval?: {
    required: boolean;
    status: 'pending' | 'approved' | 'rejected' | 'applied';
    approver?: string;
    timestamp?: Date;
    reason?: string;
  };
}

export interface ClusterHealth {
  clusterId: string;
  timestamp: Date;
  overallStatus: 'healthy' | 'warning' | 'critical' | 'unknown';
  scores: {
    availability: number;
    performance: number;
    security: number;
    cost: number;
    overall: number;
  };
  checks: Array<{
    name: string;
    status: 'pass' | 'warning' | 'fail';
    message: string;
    details?: any;
  }>;
  trends: {
    availability7d: number[];
    performance7d: number[];
    cost7d: number[];
  };
}

export class ClusterMonitor {
  private readonly client: SpotOceanClient;
  private readonly logger: Logger;
  private metricsCache = new Map<string, ClusterMetrics>();
  private recommendationsCache = new Map<string, ClusterRecommendation[]>();
  private healthCache = new Map<string, ClusterHealth>();

  constructor(client: SpotOceanClient, logger: Logger) {
    this.client = client;
    this.logger = logger;
  }

  async collectClusterMetrics(clusterId: string): Promise<ClusterMetrics> {
    try {
      const cluster = await this.client.getOceanCluster(clusterId);
      if (!cluster) {
        throw new Error(`Cluster ${clusterId} not found`);
      }

      // In a real implementation, these metrics would come from:
      // - Kubernetes metrics server
      // - Prometheus/Grafana
      // - Cloud provider APIs (AWS CloudWatch, etc.)
      // - Spot Ocean API for specific metrics

      const metrics: ClusterMetrics = {
        clusterId: cluster.id,
        clusterName: cluster.name,
        timestamp: new Date(),
        performance: await this.getPerformanceMetrics(clusterId),
        capacity: await this.getCapacityMetrics(cluster),
        workloads: await this.getWorkloadMetrics(clusterId),
        health: await this.getHealthMetrics(clusterId),
        scaling: await this.getScalingMetrics(cluster),
        costs: await this.getCostMetrics(clusterId),
      };

      this.metricsCache.set(clusterId, metrics);
      return metrics;
    } catch (error) {
      this.logger.error(`Failed to collect metrics for cluster ${clusterId}`, error);
      throw error;
    }
  }

  async getHeadroomMetrics(clusterId: string): Promise<HeadroomMetrics> {
    const cluster = await this.client.getOceanCluster(clusterId);
    if (!cluster) {
      throw new Error(`Cluster ${clusterId} not found`);
    }

    const launchSpecs = await this.client.getLaunchSpecs(clusterId);
    const clusterMetrics = await this.collectClusterMetrics(clusterId);

    // Calculate headroom based on cluster capacity and current usage
    const totalCpu = clusterMetrics.capacity.totalCpu;
    const totalMemory = clusterMetrics.capacity.totalMemory;
    const allocatedCpu = clusterMetrics.capacity.allocatedCpu;
    const allocatedMemory = clusterMetrics.capacity.allocatedMemory;

    const availableCpu = totalCpu - allocatedCpu;
    const availableMemory = totalMemory - allocatedMemory;

    // Calculate reserved headroom from launch specs
    const reservedHeadroom = launchSpecs.reduce((total, spec) => {
      const headrooms = spec.autoScale?.headrooms || [];
      return headrooms.reduce((specTotal, headroom) => ({
        cpu: specTotal.cpu + ((headroom.cpuPerUnit || 0) * (headroom.numOfUnits || 0)),
        memory: specTotal.memory + ((headroom.memoryPerUnit || 0) * (headroom.numOfUnits || 0)),
        instances: specTotal.instances + (headroom.numOfUnits || 0),
      }), total);
    }, { cpu: 0, memory: 0, instances: 0 });

    // Generate recommendations based on utilization patterns
    const cpuUtilization = clusterMetrics.performance.cpuUtilization;
    const memoryUtilization = clusterMetrics.performance.memoryUtilization;

    const recommendations = this.generateHeadroomRecommendations({
      cpuUtilization,
      memoryUtilization,
      availableCpu,
      availableMemory,
      reservedHeadroom,
    });

    return {
      clusterId,
      timestamp: new Date(),
      available: {
        cpu: availableCpu,
        memory: availableMemory,
        instances: Math.floor(Math.min(availableCpu / 1000, availableMemory / 2048)), // Rough estimate
      },
      reserved: reservedHeadroom,
      recommendations,
      efficiency: {
        utilizationScore: Math.round((cpuUtilization + memoryUtilization) / 2),
        rightsizingScore: this.calculateRightsizingScore(clusterMetrics),
        costEfficiencyScore: this.calculateCostEfficiencyScore(clusterMetrics),
      },
    };
  }

  async generateRecommendations(clusterId: string): Promise<ClusterRecommendation[]> {
    try {
      const metrics = await this.collectClusterMetrics(clusterId);
      const headroom = await this.getHeadroomMetrics(clusterId);
      
      const recommendations: ClusterRecommendation[] = [];

      // Cost optimization recommendations
      recommendations.push(...this.generateCostOptimizationRecommendations(metrics, headroom));
      
      // Performance improvement recommendations
      recommendations.push(...this.generatePerformanceRecommendations(metrics, headroom));
      
      // Capacity adjustment recommendations
      recommendations.push(...this.generateCapacityRecommendations(metrics, headroom));

      // Security enhancement recommendations
      recommendations.push(...this.generateSecurityRecommendations(metrics));

      // Sort by priority and confidence
      const sortedRecommendations = recommendations.sort((a, b) => {
        const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
        if (a.priority !== b.priority) {
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        }
        return b.metadata.confidence - a.metadata.confidence;
      });

      this.recommendationsCache.set(clusterId, sortedRecommendations);
      return sortedRecommendations;
    } catch (error) {
      this.logger.error(`Failed to generate recommendations for cluster ${clusterId}`, error);
      throw error;
    }
  }

  async getClusterHealth(clusterId: string): Promise<ClusterHealth> {
    const metrics = await this.collectClusterMetrics(clusterId);
    
    const checks = [
      {
        name: 'Node Health',
        status: this.getNodeHealthStatus(metrics),
        message: this.getNodeHealthMessage(metrics),
      },
      {
        name: 'Resource Utilization',
        status: this.getUtilizationStatus(metrics),
        message: this.getUtilizationMessage(metrics),
      },
      {
        name: 'Cost Efficiency',
        status: this.getCostEfficiencyStatus(metrics),
        message: this.getCostEfficiencyMessage(metrics),
      },
      {
        name: 'Scaling Behavior',
        status: this.getScalingHealthStatus(metrics),
        message: this.getScalingHealthMessage(metrics),
      },
    ];

    const scores = {
      availability: this.calculateAvailabilityScore(metrics),
      performance: this.calculatePerformanceScore(metrics),
      security: this.calculateSecurityScore(metrics),
      cost: this.calculateCostEfficiencyScore(metrics),
      overall: 0,
    };
    scores.overall = Math.round((scores.availability + scores.performance + scores.security + scores.cost) / 4);

    const overallStatus = this.determineOverallStatus(checks, scores.overall);

    // Mock 7-day trends (in a real implementation, this would come from time series data)
    const trends = {
      availability7d: this.generateMockTrend(scores.availability, 7),
      performance7d: this.generateMockTrend(scores.performance, 7),
      cost7d: this.generateMockTrend(scores.cost, 7),
    };

    const health: ClusterHealth = {
      clusterId,
      timestamp: new Date(),
      overallStatus,
      scores,
      checks: checks as any,
      trends,
    };

    this.healthCache.set(clusterId, health);
    return health;
  }

  private async getPerformanceMetrics(_clusterId: string): Promise<ClusterMetrics['performance']> {
    // Mock performance metrics - in reality, these would come from monitoring systems
    return {
      cpuUtilization: Math.round(Math.random() * 40 + 30), // 30-70%
      memoryUtilization: Math.round(Math.random() * 35 + 25), // 25-60%
      networkUtilization: Math.round(Math.random() * 20 + 10), // 10-30%
      diskUtilization: Math.round(Math.random() * 30 + 20), // 20-50%
    };
  }

  private async getCapacityMetrics(cluster: OceanCluster): Promise<ClusterMetrics['capacity']> {
    const capacity = cluster.capacity || { target: 3, minimum: 1, maximum: 10 };
    
    return {
      totalNodes: capacity.target,
      runningNodes: capacity.target - Math.floor(Math.random() * 2), // Slight variation
      pendingNodes: Math.floor(Math.random() * 2),
      failedNodes: Math.floor(Math.random() * 0.3),
      totalCpu: capacity.target * 4000, // 4 vCPUs per node average
      totalMemory: capacity.target * 8192, // 8GB per node average
      allocatedCpu: Math.round(capacity.target * 4000 * (0.3 + Math.random() * 0.4)), // 30-70% allocated
      allocatedMemory: Math.round(capacity.target * 8192 * (0.25 + Math.random() * 0.35)), // 25-60% allocated
    };
  }

  private async getWorkloadMetrics(_clusterId: string): Promise<ClusterMetrics['workloads']> {
    const baseCount = 20 + Math.floor(Math.random() * 30);
    
    return {
      totalPods: baseCount,
      runningPods: Math.round(baseCount * (0.85 + Math.random() * 0.1)),
      pendingPods: Math.floor(Math.random() * 3),
      failedPods: Math.floor(Math.random() * 2),
      totalContainers: Math.round(baseCount * (1.2 + Math.random() * 0.5)),
    };
  }

  private async getHealthMetrics(_clusterId: string): Promise<ClusterMetrics['health']> {
    const healthStatuses: ClusterMetrics['health']['status'][] = ['healthy', 'warning', 'critical'];
    const randomStatus = healthStatuses[Math.floor(Math.random() * healthStatuses.length)];
    
    return {
      status: randomStatus,
      issues: randomStatus === 'healthy' ? [] : ['High memory utilization', 'Pending pods detected'],
      lastHeartbeat: new Date(Date.now() - Math.random() * 60000), // Last minute
    };
  }

  private async getScalingMetrics(cluster: OceanCluster): Promise<ClusterMetrics['scaling']> {
    return {
      scaleUpEvents: Math.floor(Math.random() * 5),
      scaleDownEvents: Math.floor(Math.random() * 3),
      lastScaleAction: new Date(Date.now() - Math.random() * 3600000), // Last hour
      scalingEnabled: cluster.autoScaler?.isEnabled || true,
    };
  }

  private async getCostMetrics(_clusterId: string): Promise<ClusterMetrics['costs']> {
    const hourlyRate = 5 + Math.random() * 15; // $5-20/hour
    const spotSavingsPercentage = 40 + Math.random() * 30; // 40-70% savings
    const spotSavings = hourlyRate * (spotSavingsPercentage / 100);
    
    return {
      hourlyRate,
      dailyCost: hourlyRate * 24,
      monthlyCost: hourlyRate * 24 * 30,
      spotSavings,
      spotSavingsPercentage,
    };
  }

  private generateHeadroomRecommendations(data: {
    cpuUtilization: number;
    memoryUtilization: number;
    availableCpu: number;
    availableMemory: number;
    reservedHeadroom: { cpu: number; memory: number; instances: number };
  }) {
    const reasoning: string[] = [];
    
    // Analyze utilization patterns
    if (data.cpuUtilization > 80) {
      reasoning.push('High CPU utilization detected - increase CPU headroom');
    } else if (data.cpuUtilization < 30) {
      reasoning.push('Low CPU utilization - reduce CPU headroom to save costs');
    }

    if (data.memoryUtilization > 75) {
      reasoning.push('High memory utilization detected - increase memory headroom');
    } else if (data.memoryUtilization < 25) {
      reasoning.push('Low memory utilization - reduce memory headroom to save costs');
    }

    // Calculate optimal headroom
    const targetCpuHeadroom = Math.max(1000, data.availableCpu * 0.2); // 20% of available or minimum 1000m
    const targetMemoryHeadroom = Math.max(2048, data.availableMemory * 0.2); // 20% of available or minimum 2GB
    const targetInstanceHeadroom = Math.ceil(Math.max(1, data.reservedHeadroom.instances * 0.1));

    return {
      targetCpu: targetCpuHeadroom,
      targetMemory: targetMemoryHeadroom,
      targetInstances: targetInstanceHeadroom,
      reasoning,
    };
  }

  private generateCostOptimizationRecommendations(
    metrics: ClusterMetrics,
    _headroom: HeadroomMetrics
  ): ClusterRecommendation[] {
    const recommendations: ClusterRecommendation[] = [];

    // Right-sizing recommendation
    if (metrics.performance.cpuUtilization < 30 && metrics.performance.memoryUtilization < 30) {
      recommendations.push({
        id: `cost-rightsize-${metrics.clusterId}`,
        clusterId: metrics.clusterId,
        type: 'cost-optimization',
        priority: 'medium',
        title: 'Right-size Cluster Capacity',
        description: 'Cluster is under-utilized. Reducing capacity could save costs without impacting performance.',
        impact: {
          costSavings: {
            monthly: Math.round(metrics.costs.monthlyCost * 0.3),
            percentage: 30,
          },
        },
        recommendation: {
          action: 'Reduce cluster target capacity',
          currentConfig: { targetCapacity: metrics.capacity.totalNodes },
          recommendedConfig: { targetCapacity: Math.max(1, Math.floor(metrics.capacity.totalNodes * 0.7)) },
          steps: [
            'Review current workload requirements',
            'Reduce target capacity by 30%',
            'Monitor performance for 1 week',
            'Adjust if needed',
          ],
        },
        metadata: {
          confidence: 0.8,
          effort: 'low',
          reversible: true,
          automatable: true,
          created: new Date(),
          validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        },
        approval: {
          required: false,
          status: 'pending',
        },
      });
    }

    // Spot instance optimization
    if (metrics.costs.spotSavingsPercentage < 60) {
      recommendations.push({
        id: `cost-spot-${metrics.clusterId}`,
        clusterId: metrics.clusterId,
        type: 'cost-optimization',
        priority: 'high',
        title: 'Increase Spot Instance Usage',
        description: 'Increasing spot instance percentage could provide significant cost savings.',
        impact: {
          costSavings: {
            monthly: Math.round(metrics.costs.monthlyCost * 0.25),
            percentage: 25,
          },
        },
        recommendation: {
          action: 'Increase spot percentage to 80%',
          currentConfig: { spotPercentage: metrics.costs.spotSavingsPercentage },
          recommendedConfig: { spotPercentage: 80 },
          steps: [
            'Update cluster configuration',
            'Increase spot percentage to 80%',
            'Enable spot instance diversification',
            'Monitor instance interruptions',
          ],
        },
        metadata: {
          confidence: 0.9,
          effort: 'low',
          reversible: true,
          automatable: true,
          created: new Date(),
          validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days
        },
        approval: {
          required: false,
          status: 'pending',
        },
      });
    }

    return recommendations;
  }

  private generatePerformanceRecommendations(
    metrics: ClusterMetrics,
    _headroom: HeadroomMetrics
  ): ClusterRecommendation[] {
    const recommendations: ClusterRecommendation[] = [];

    // High utilization warning
    if (metrics.performance.cpuUtilization > 80 || metrics.performance.memoryUtilization > 80) {
      recommendations.push({
        id: `perf-scale-${metrics.clusterId}`,
        clusterId: metrics.clusterId,
        type: 'performance-improvement',
        priority: 'high',
        title: 'Scale Cluster to Handle High Utilization',
        description: 'Cluster is experiencing high resource utilization which may impact performance.',
        impact: {
          performanceImprovement: {
            metric: 'Response Time',
            improvement: '30% faster response times',
          },
        },
        recommendation: {
          action: 'Increase cluster capacity',
          currentConfig: { targetCapacity: metrics.capacity.totalNodes },
          recommendedConfig: { targetCapacity: metrics.capacity.totalNodes + 2 },
          steps: [
            'Increase target capacity by 2 nodes',
            'Monitor performance improvements',
            'Adjust headroom settings',
            'Review in 3 days',
          ],
        },
        metadata: {
          confidence: 0.85,
          effort: 'medium',
          reversible: true,
          automatable: true,
          created: new Date(),
          validUntil: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // 3 days
        },
        approval: {
          required: true,
          status: 'pending',
        },
      });
    }

    return recommendations;
  }

  private generateCapacityRecommendations(
    metrics: ClusterMetrics,
    headroom: HeadroomMetrics
  ): ClusterRecommendation[] {
    const recommendations: ClusterRecommendation[] = [];

    // Headroom optimization
    if (headroom.efficiency.utilizationScore < 50) {
      recommendations.push({
        id: `capacity-headroom-${metrics.clusterId}`,
        clusterId: metrics.clusterId,
        type: 'capacity-adjustment',
        priority: 'medium',
        title: 'Optimize Headroom Configuration',
        description: 'Current headroom configuration is inefficient and could be optimized.',
        impact: {
          costSavings: {
            monthly: Math.round(metrics.costs.monthlyCost * 0.15),
            percentage: 15,
          },
        },
        recommendation: {
          action: 'Adjust headroom settings',
          currentConfig: { reserved: headroom.reserved },
          recommendedConfig: { recommended: headroom.recommendations },
          steps: [
            'Review current headroom utilization',
            'Adjust CPU and memory headroom',
            'Update launch specifications',
            'Monitor scaling behavior',
          ],
        },
        metadata: {
          confidence: 0.75,
          effort: 'medium',
          reversible: true,
          automatable: false,
          created: new Date(),
          validUntil: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), // 10 days
        },
        approval: {
          required: true,
          status: 'pending',
        },
      });
    }

    return recommendations;
  }

  private generateSecurityRecommendations(metrics: ClusterMetrics): ClusterRecommendation[] {
    const recommendations: ClusterRecommendation[] = [];

    // Mock security recommendation
    if (Math.random() > 0.7) {
      recommendations.push({
        id: `security-update-${metrics.clusterId}`,
        clusterId: metrics.clusterId,
        type: 'security-enhancement',
        priority: 'medium',
        title: 'Update Node AMI',
        description: 'Newer AMI versions are available with security patches.',
        impact: {
          riskReduction: {
            area: 'Security Vulnerabilities',
            impact: 'Reduced exposure to known vulnerabilities',
          },
        },
        recommendation: {
          action: 'Update to latest AMI',
          currentConfig: { amiId: 'ami-old123' },
          recommendedConfig: { amiId: 'ami-new456' },
          steps: [
            'Review latest AMI version',
            'Schedule maintenance window',
            'Update launch configuration',
            'Roll out updated nodes',
          ],
        },
        metadata: {
          confidence: 0.9,
          effort: 'high',
          reversible: true,
          automatable: false,
          created: new Date(),
          validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
        },
        approval: {
          required: true,
          status: 'pending',
        },
      });
    }

    return recommendations;
  }

  // Health calculation helper methods
  private calculateRightsizingScore(metrics: ClusterMetrics): number {
    const cpuEfficiency = Math.min(100, metrics.performance.cpuUtilization);
    const memoryEfficiency = Math.min(100, metrics.performance.memoryUtilization);
    return Math.round((cpuEfficiency + memoryEfficiency) / 2);
  }

  private calculateCostEfficiencyScore(metrics: ClusterMetrics): number {
    const spotSavingsScore = Math.min(100, metrics.costs.spotSavingsPercentage);
    const utilizationScore = Math.min(100, (metrics.performance.cpuUtilization + metrics.performance.memoryUtilization) / 2);
    return Math.round((spotSavingsScore + utilizationScore) / 2);
  }

  private getNodeHealthStatus(metrics: ClusterMetrics): 'pass' | 'warning' | 'fail' {
    const healthyRatio = metrics.capacity.runningNodes / metrics.capacity.totalNodes;
    if (healthyRatio > 0.9) return 'pass';
    if (healthyRatio > 0.7) return 'warning';
    return 'fail';
  }

  private getNodeHealthMessage(metrics: ClusterMetrics): string {
    return `${metrics.capacity.runningNodes}/${metrics.capacity.totalNodes} nodes are healthy`;
  }

  private getUtilizationStatus(metrics: ClusterMetrics): 'pass' | 'warning' | 'fail' {
    const avgUtilization = (metrics.performance.cpuUtilization + metrics.performance.memoryUtilization) / 2;
    if (avgUtilization < 80) return 'pass';
    if (avgUtilization < 90) return 'warning';
    return 'fail';
  }

  private getUtilizationMessage(metrics: ClusterMetrics): string {
    const avgUtilization = Math.round((metrics.performance.cpuUtilization + metrics.performance.memoryUtilization) / 2);
    return `Average utilization: ${avgUtilization}%`;
  }

  private getCostEfficiencyStatus(metrics: ClusterMetrics): 'pass' | 'warning' | 'fail' {
    if (metrics.costs.spotSavingsPercentage > 60) return 'pass';
    if (metrics.costs.spotSavingsPercentage > 30) return 'warning';
    return 'fail';
  }

  private getCostEfficiencyMessage(metrics: ClusterMetrics): string {
    return `Spot savings: ${metrics.costs.spotSavingsPercentage.toFixed(1)}%`;
  }

  private getScalingHealthStatus(metrics: ClusterMetrics): 'pass' | 'warning' | 'fail' {
    if (!metrics.scaling.scalingEnabled) return 'fail';
    if (metrics.scaling.scaleUpEvents + metrics.scaling.scaleDownEvents > 10) return 'warning';
    return 'pass';
  }

  private getScalingHealthMessage(metrics: ClusterMetrics): string {
    return `${metrics.scaling.scaleUpEvents} scale-up, ${metrics.scaling.scaleDownEvents} scale-down events`;
  }

  private calculateAvailabilityScore(metrics: ClusterMetrics): number {
    const nodeHealth = metrics.capacity.runningNodes / metrics.capacity.totalNodes;
    const podHealth = metrics.workloads.runningPods / metrics.workloads.totalPods;
    return Math.round(((nodeHealth + podHealth) / 2) * 100);
  }

  private calculatePerformanceScore(metrics: ClusterMetrics): number {
    const avgUtilization = (metrics.performance.cpuUtilization + metrics.performance.memoryUtilization) / 2;
    // Optimal utilization is around 60-70%
    const performanceScore = 100 - Math.abs(65 - avgUtilization);
    return Math.max(0, Math.round(performanceScore));
  }

  private calculateSecurityScore(metrics: ClusterMetrics): number {
    // Mock security score based on cluster health
    return metrics.health.status === 'healthy' ? 90 : metrics.health.status === 'warning' ? 70 : 40;
  }

  private determineOverallStatus(checks: any[], overallScore: number): ClusterHealth['overallStatus'] {
    const criticalChecks = checks.filter(c => c.status === 'fail').length;
    const warningChecks = checks.filter(c => c.status === 'warning').length;

    if (criticalChecks > 0 || overallScore < 50) return 'critical';
    if (warningChecks > 0 || overallScore < 75) return 'warning';
    return 'healthy';
  }

  private generateMockTrend(currentValue: number, days: number): number[] {
    const trend = [];
    let value = currentValue;
    
    for (let i = 0; i < days; i++) {
      value += (Math.random() - 0.5) * 10; // Random walk
      value = Math.max(0, Math.min(100, value)); // Keep in bounds
      trend.push(Math.round(value));
    }
    
    return trend;
  }

  // Cache management
  getCachedMetrics(clusterId: string): ClusterMetrics | undefined {
    return this.metricsCache.get(clusterId);
  }

  getCachedRecommendations(clusterId: string): ClusterRecommendation[] {
    return this.recommendationsCache.get(clusterId) || [];
  }

  getCachedHealth(clusterId: string): ClusterHealth | undefined {
    return this.healthCache.get(clusterId);
  }

  clearCache(clusterId?: string): void {
    if (clusterId) {
      this.metricsCache.delete(clusterId);
      this.recommendationsCache.delete(clusterId);
      this.healthCache.delete(clusterId);
    } else {
      this.metricsCache.clear();
      this.recommendationsCache.clear();
      this.healthCache.clear();
    }
  }
}