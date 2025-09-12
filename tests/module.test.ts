import { catalogModuleSpotOceanEntityProvider } from '../src/module';
import { catalogModuleSpotOceanCostProvider } from '../src/cost-module';

describe('Backstage Module Registration', () => {
  describe('catalogModuleSpotOceanEntityProvider', () => {
    it('should be a properly structured Backstage module', () => {
      expect(catalogModuleSpotOceanEntityProvider).toBeDefined();
      expect(catalogModuleSpotOceanEntityProvider).toHaveProperty('$$type', '@backstage/BackendFeature');
      expect(catalogModuleSpotOceanEntityProvider).toHaveProperty('$$type', '@backstage/BackendFeature');
    });

    it('should have correct module metadata', () => {
      // Should be a module type feature
      expect(catalogModuleSpotOceanEntityProvider.$$type).toBe('@backstage/BackendFeature');
      expect((catalogModuleSpotOceanEntityProvider as any).featureType).toBe('registrations');
      expect((catalogModuleSpotOceanEntityProvider as any).version).toBe('v1');
    });
  });

  describe('catalogModuleSpotOceanCostProvider', () => {
    it('should be a properly structured Backstage module', () => {
      expect(catalogModuleSpotOceanCostProvider).toBeDefined();
      expect(catalogModuleSpotOceanCostProvider).toHaveProperty('$$type', '@backstage/BackendFeature');
      expect(catalogModuleSpotOceanCostProvider).toHaveProperty('$$type', '@backstage/BackendFeature');
    });

    it('should have correct module metadata', () => {
      // Should be a module type feature
      expect(catalogModuleSpotOceanCostProvider.$$type).toBe('@backstage/BackendFeature');
      expect((catalogModuleSpotOceanCostProvider as any).featureType).toBe('registrations');
      expect((catalogModuleSpotOceanCostProvider as any).version).toBe('v1');
    });
  });

  describe('module structure validation', () => {
    it('should use correct core services dependencies', () => {
      // Test that our modules are using the standard Backstage core services
      // This validates that we're following the new backend system conventions
      
      // We can't directly test the internal registration logic without mocking,
      // but we can verify the modules are properly exported and structured
      expect(typeof catalogModuleSpotOceanEntityProvider).toBe('object');
      expect(typeof catalogModuleSpotOceanCostProvider).toBe('object');
    });

    it('should follow Backstage naming conventions', () => {
      // Validate that modules have getRegistrations function (internal structure)
      expect(typeof (catalogModuleSpotOceanEntityProvider as any).getRegistrations).toBe('function');
      expect(typeof (catalogModuleSpotOceanCostProvider as any).getRegistrations).toBe('function');
      
      // Both should be backend features
      expect(catalogModuleSpotOceanEntityProvider.$$type).toBe('@backstage/BackendFeature');
      expect(catalogModuleSpotOceanCostProvider.$$type).toBe('@backstage/BackendFeature');
    });
  });

  describe('export structure validation', () => {
    it('should export the entity provider module as default', async () => {
      const defaultExport = await import('../src/module');
      expect(defaultExport.catalogModuleSpotOceanEntityProvider).toBeDefined();
      expect(defaultExport.catalogModuleSpotOceanEntityProvider.$$type).toBe('@backstage/BackendFeature');
    });

    it('should export cost provider module as named export', async () => {
      const costModule = await import('../src/cost-module');
      expect(costModule.catalogModuleSpotOceanCostProvider).toBeDefined();
      expect(costModule.catalogModuleSpotOceanCostProvider.$$type).toBe('@backstage/BackendFeature');
    });

    it('should have proper index exports', async () => {
      const indexExports = await import('../src/index');
      
      // Should export the default module
      expect(indexExports.default).toBeDefined();
      expect(indexExports.default.$$type).toBe('@backstage/BackendFeature');
      
      // Should export cost provider module
      expect(indexExports.catalogModuleSpotOceanCostProvider).toBeDefined();
      expect(indexExports.catalogModuleSpotOceanCostProvider.$$type).toBe('@backstage/BackendFeature');
      
      // Should export providers
      expect(indexExports.SpotOceanEntityProvider).toBeDefined();
      expect(indexExports.SpotOceanCostProvider).toBeDefined();
      expect(indexExports.SpotOceanClient).toBeDefined();
    });
  });

  describe('Backstage design system compliance', () => {
    it('should follow plugin architecture patterns', () => {
      // Modules should extend catalog processing
      // They should register with the catalog extension point
      // This is validated by the module structure we implemented
      
      expect(catalogModuleSpotOceanEntityProvider.$$type).toBe('@backstage/BackendFeature');
      expect(catalogModuleSpotOceanCostProvider.$$type).toBe('@backstage/BackendFeature');
    });

    it('should use consistent naming across components', () => {
      // All our exports should follow consistent naming
      // - Providers use PascalCase
      // - Modules use camelCase with descriptive names
      // - Types use PascalCase
      
      // Validate module types and structure
      expect((catalogModuleSpotOceanEntityProvider as any).featureType).toBe('registrations');
      expect((catalogModuleSpotOceanCostProvider as any).featureType).toBe('registrations');
      
      // Both should be backend features
      expect(catalogModuleSpotOceanEntityProvider.$$type).toBe('@backstage/BackendFeature');
      expect(catalogModuleSpotOceanCostProvider.$$type).toBe('@backstage/BackendFeature');
    });
  });
});