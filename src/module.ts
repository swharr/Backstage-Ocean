import {
  coreServices,
  createBackendModule,
} from '@backstage/backend-plugin-api';
import { catalogProcessingExtensionPoint } from '@backstage/plugin-catalog-node/alpha';
import { SpotOceanEntityProvider } from './providers/SpotOceanEntityProvider';

export const catalogModuleSpotOceanEntityProvider = createBackendModule({
  pluginId: 'catalog',
  moduleId: 'spot-ocean-entity-provider',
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
          .getConfigArray('catalog.providers.spotOcean')
          .map(providerConfig => {
            const schedule = providerConfig.has('schedule')
              ? {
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
                }
              : undefined;

            return SpotOceanEntityProvider.fromConfig(config, {
              discovery,
              logger,
              schedule: schedule
                ? {
                    frequency: schedule.frequency,
                    timeout: schedule.timeout,
                    initialDelay: schedule.initialDelay,
                  }
                : undefined,
              scheduler,
            });
          });

        catalog.addEntityProvider(providers);
      },
    });
  },
});