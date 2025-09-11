import { catalogModuleSpotOceanCostProvider } from '../src/cost-module';
import { createBackendModule } from '@backstage/backend-plugin-api';

// Mock the module creation
jest.mock('@backstage/backend-plugin-api', () => ({
  createBackendModule: jest.fn(),
  coreServices: {
    logger: 'logger',
    config: 'config',
    scheduler: 'scheduler',
    discovery: 'discovery',
  },
  catalogServiceRef: 'catalogServiceRef',
}));

describe('catalogModuleSpotOceanCostProvider', () => {
  const mockCreateBackendModule = createBackendModule as jest.MockedFunction<typeof createBackendModule>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should create a cost provider backend module', () => {
    expect(catalogModuleSpotOceanCostProvider).toBeDefined();
    expect(mockCreateBackendModule).toHaveBeenCalledWith({
      pluginId: 'catalog',
      moduleId: 'spot-ocean-cost-provider',
      register: expect.any(Function),
    });
  });

  it('should register with correct module configuration', () => {
    const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
    
    expect(moduleConfig.pluginId).toBe('catalog');
    expect(moduleConfig.moduleId).toBe('spot-ocean-cost-provider');
    expect(moduleConfig.register).toBeInstanceOf(Function);
  });

  describe('cost provider registration', () => {
    it('should register cost entity provider', () => {
      const mockRegister = jest.fn();
      const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
      
      // Call the register function
      moduleConfig.register(mockRegister);
      
      // Should register the cost provider
      expect(mockRegister).toHaveBeenCalled();
    });
  });

  describe('module structure', () => {
    it('should have valid module structure', () => {
      const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
      
      expect(moduleConfig).toMatchObject({
        pluginId: 'catalog',
        moduleId: 'spot-ocean-cost-provider',
        register: expect.any(Function),
      });
    });

    it('should be separate from entity provider module', () => {
      // Cost module should have different module ID than entity provider
      const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
      expect(moduleConfig.moduleId).toBe('spot-ocean-cost-provider');
      expect(moduleConfig.moduleId).not.toBe('spot-ocean-entity-provider');
    });
  });

  describe('integration', () => {
    it('should integrate with catalog system', () => {
      const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
      expect(moduleConfig.pluginId).toBe('catalog');
    });

    it('should be a valid Backstage module', () => {
      // Should create module successfully without errors
      expect(mockCreateBackendModule).toHaveBeenCalledTimes(1);
      expect(mockCreateBackendModule).toHaveBeenCalledWith(
        expect.objectContaining({
          pluginId: expect.any(String),
          moduleId: expect.any(String),
          register: expect.any(Function),
        })
      );
    });
  });

  describe('dependency injection', () => {
    it('should register dependencies correctly', () => {
      const mockRegisterFunc = jest.fn();
      const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
      
      // Execute the register function
      moduleConfig.register(mockRegisterFunc);
      
      // Should have called the register function with dependencies
      expect(mockRegisterFunc).toHaveBeenCalled();
    });
  });
});