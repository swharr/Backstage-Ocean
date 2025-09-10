export { SpotOceanEntityProvider } from './providers/SpotOceanEntityProvider';
export { SpotOceanClient } from './client/SpotOceanClient';
export type { 
  SpotOceanConfig, 
  OceanCluster, 
  LaunchSpec, 
  ElastigroupConfig 
} from './client/SpotOceanClient';
export { catalogModuleSpotOceanEntityProvider as default } from './module';