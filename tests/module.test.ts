import { catalogModuleSpotOceanEntityProvider } from '../src/module';
import { createBackendModule } from '@backstage/backend-plugin-api';

// Mock the module creation to test our configuration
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

describe('catalogModuleSpotOceanEntityProvider', () => {
  const mockCreateBackendModule = createBackendModule as jest.MockedFunction<typeof createBackendModule>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should create a backend module with correct configuration', () => {
    expect(catalogModuleSpotOceanEntityProvider).toBeDefined();
    expect(mockCreateBackendModule).toHaveBeenCalledWith({
      pluginId: 'catalog',
      moduleId: 'spot-ocean-entity-provider',
      register: expect.any(Function),
    });
  });

  it('should register the module with correct dependencies', () => {
    const mockRegisterCall = mockCreateBackendModule.mock.calls[0];
    expect(mockRegisterCall).toBeDefined();
    
    const moduleConfig = mockRegisterCall[0];
    expect(moduleConfig.pluginId).toBe('catalog');
    expect(moduleConfig.moduleId).toBe('spot-ocean-entity-provider');
    expect(moduleConfig.register).toBeInstanceOf(Function);
  });

  it('should have the correct module structure', () => {
    const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
    
    // The register function should be properly defined
    expect(typeof moduleConfig.register).toBe('function');
    
    // Should integrate with the catalog system
    expect(moduleConfig.pluginId).toBe('catalog');
  });

  describe('module registration', () => {
    it('should register entity provider factory', () => {
      const mockRegister = jest.fn();
      const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
      
      // Call the register function to test its behavior
      moduleConfig.register(mockRegister);
      
      // Should register an entity provider
      expect(mockRegister).toHaveBeenCalled();
    });
  });

  describe('configuration validation', () => {
    it('should be a valid Backstage module', () => {
      // Module should be created successfully
      expect(mockCreateBackendModule).toHaveBeenCalledTimes(1);
      
      // Should have the expected structure
      const call = mockCreateBackendModule.mock.calls[0][0];
      expect(call).toMatchObject({
        pluginId: 'catalog',
        moduleId: 'spot-ocean-entity-provider',
        register: expect.any(Function),
      });
    });

    it('should integrate with catalog plugin', () => {
      const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
      expect(moduleConfig.pluginId).toBe('catalog');
    });

    it('should have unique module ID', () => {
      const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
      expect(moduleConfig.moduleId).toBe('spot-ocean-entity-provider');
    });
  });
});

describe('module dependencies', () => {
  it('should declare required service dependencies', () => {
    // The module should depend on core services
    const moduleConfig = mockCreateBackendModule.mock.calls[0][0];
    
    // Test that the register function exists and can be called
    expect(moduleConfig.register).toBeInstanceOf(Function);
    
    // In a real scenario, this would register dependencies
    const mockRegisterFunc = jest.fn();
    moduleConfig.register(mockRegisterFunc);
    
    expect(mockRegisterFunc).toHaveBeenCalled();
  });
});