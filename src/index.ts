export { SpotOceanEntityProvider } from './providers/SpotOceanEntityProvider';
export { SpotOceanCostProvider } from './providers/SpotOceanCostProvider';
export { SpotOceanClient } from './client/SpotOceanClient';
export type { 
  SpotOceanConfig, 
  OceanCluster, 
  LaunchSpec, 
  ElastigroupConfig,
  CostAttribution,
  TeamCostSummary,
  ServiceCostSummary
} from './client/SpotOceanClient';
export { catalogModuleSpotOceanEntityProvider as default } from './module';
export { catalogModuleSpotOceanCostProvider } from './cost-module';
// React components exports - temporarily disabled for CI
// export { 
//   CostSummaryCard, 
//   CostAttributionTable, 
//   OptimizationDashboard, 
//   OptimizationPolicyCard,
//   ClusterStatusDashboard,
//   HeadroomVisualization,
//   CostOptimizationDashboard,
//   SpotOceanOverviewPage,
//   RealTimeStatusMonitor
// } from './components';

// Resource Optimization exports
export { ResourceOptimizer } from './optimization/ResourceOptimizer';
export { OptimizationPolicyManager, DEFAULT_OPTIMIZATION_POLICIES, DEFAULT_OPTIMIZATION_CONFIG } from './optimization/OptimizationPolicies';
export { ResourceRequestInterceptor } from './optimization/RequestInterceptor';
export { OptimizationClient } from './optimization/OptimizationClient';

// Resource Optimization types
export type {
  OptimizationPolicy,
  EnvironmentContext,
  OptimizationResult,
  OptimizationConfig,
} from './optimization/ResourceOptimizer';

export type {
  InterceptorConfig,
  RequestContext,
  InterceptionResult,
  NotificationEvent,
} from './optimization/RequestInterceptor';

export type {
  OptimizationClientConfig,
  OptimizationSummary,
  BatchOptimizationRequest,
  BatchOptimizationResult,
} from './optimization/OptimizationClient';

// Monitoring and Recommendations exports
export { ClusterMonitor } from './monitoring/ClusterMonitor';
export { RecommendationManager } from './monitoring/RecommendationManager';

export type {
  ClusterMetrics,
  ClusterHealth,
  ClusterRecommendation,
  HeadroomMetrics,
} from './monitoring/ClusterMonitor';

export type {
  ApprovalRequest,
  ChangeExecution,
} from './monitoring/RecommendationManager';

// Notification exports - temporarily disabled for CI
// export { NotificationProvider, useNotifications, NotificationHelpers } from './notifications/NotificationService';
// export type { NotificationConfig, NotificationMessage } from './notifications/NotificationService';