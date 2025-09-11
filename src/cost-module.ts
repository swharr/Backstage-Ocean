import {
  coreServices,
  createBackendModule,
} from '@backstage/backend-plugin-api';
import { catalogProcessingExtensionPoint } from '@backstage/plugin-catalog-node/alpha';
import { SpotOceanCostProvider } from './providers/SpotOceanCostProvider';

export const catalogModuleSpotOceanCostProvider = createBackendModule({
  pluginId: 'catalog',
  moduleId: 'spot-ocean-cost-provider',
  register(reg) {
    reg.registerInit({
      deps: {
        catalog: catalogProcessingExtensionPoint,
        config: coreServices.rootConfig,
        discovery: coreServices.discovery,
        logger: coreServices.logger,
        scheduler: coreServices.scheduler,
      },
      async init({ catalog, config, discovery, logger, scheduler }) {
        const providers = config
          .getConfigArray('catalog.providers.spotOceanCost')
          .map(providerConfig => {
            const schedule = providerConfig.has('schedule')
              ? scheduler.createScheduledTaskRunner({
                  frequency: {
                    minutes: providerConfig.getNumber('schedule.frequency.minutes'),
                  },
                  timeout: {
                    minutes: providerConfig.getNumber('schedule.timeout.minutes'),
                  },
                  initialDelay: providerConfig.has('schedule.initialDelay')
                    ? {
                        seconds: providerConfig.getNumber('schedule.initialDelay.seconds'),
                      }
                    : undefined,
                })
              : undefined;

            return SpotOceanCostProvider.fromConfig(providerConfig, {
              discovery,
              logger,
              schedule,
              scheduler,
            });
          });

        catalog.addEntityProvider(providers);
      },
    });
  },
});