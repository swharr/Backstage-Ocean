# Testing Guide

Comprehensive testing documentation for the Spot Ocean Backstage Provider.

## Test Coverage Overview

The provider includes extensive test coverage across all modules:

### Core Modules
- ✅ **SpotOceanClient** - API client with cost attribution
- ✅ **SpotOceanEntityProvider** - Catalog entity discovery
- ✅ **SpotOceanCostProvider** - Cost attribution provider

### Optimization Modules  
- ✅ **ResourceOptimizer** - Environment-based optimization
- ✅ **OptimizationPolicies** - Policy management
- ✅ **OptimizationClient** - High-level optimization API
- ✅ **RequestInterceptor** - Request interception and approval

### Monitoring Modules
- ✅ **ClusterMonitor** - Real-time metrics collection
- ✅ **RecommendationManager** - Approval workflows and execution

### UI Components
- ✅ **React Components** - Dashboard components and notifications
- ✅ **NotificationService** - Multi-channel notification system

### Backend Modules
- ✅ **Module Configuration** - Backstage module setup
- ✅ **Cost Module** - Cost provider module registration

## Running Tests

### Quick Test Run
```bash
yarn test
```

### Full Coverage Analysis
```bash
./scripts/test-coverage.sh
```

### Watch Mode (Development)
```bash
yarn test:watch
```

### Coverage with Report
```bash
yarn test --coverage
```

### Open Coverage Report
```bash
./scripts/test-coverage.sh --open
```

## Test Structure

### Test Organization
```
tests/
├── setup.ts                           # Jest configuration
├── SpotOceanClient.test.ts            # API client tests
├── SpotOceanClient.cost.test.ts       # Cost attribution tests
├── SpotOceanEntityProvider.test.ts    # Entity provider tests
├── SpotOceanCostProvider.test.ts      # Cost provider tests
├── ResourceOptimizer.test.ts          # Optimization engine tests
├── OptimizationPolicies.test.ts       # Policy management tests
├── OptimizationClient.test.ts         # Optimization API tests
├── RequestInterceptor.test.ts         # Request interception tests
├── ClusterMonitor.test.ts             # Monitoring tests
├── RecommendationManager.test.ts      # Approval workflow tests
├── NotificationService.test.tsx       # Notification system tests
├── components.test.tsx                # React component tests
├── module.test.ts                     # Backend module tests
└── cost-module.test.ts               # Cost module tests
```

### Test Categories

#### Unit Tests
- Individual function and method testing
- Isolated component behavior
- Mock dependencies and external services
- Edge case handling

#### Integration Tests
- Module interaction testing
- API client integration
- Provider registration
- Configuration validation

#### Component Tests
- React component rendering
- User interaction testing
- Accessibility compliance
- Performance optimization

#### Mock Strategy
- External APIs (Spot Ocean API)
- Browser APIs (Notification, Storage)
- Backstage services
- Material-UI components

## Coverage Requirements

### Global Thresholds
- **Lines**: 80% minimum
- **Functions**: 80% minimum  
- **Branches**: 80% minimum
- **Statements**: 80% minimum

### Per-Module Coverage
Each module must maintain 80%+ coverage across all metrics.

### Coverage Exclusions
- TypeScript declaration files (*.d.ts)
- Index files (index.ts)
- Story files (*.stories.tsx)

## Test Configuration

### Jest Configuration
```javascript
// jest.config.js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/index.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
};
```

### Test Environment Setup
```typescript
// tests/setup.ts
import '@testing-library/jest-dom';

// Mock browser APIs
global.fetch = jest.fn();
global.localStorage = mockLocalStorage;
global.Notification = mockNotification;
```

## Testing Patterns

### API Client Testing
```typescript
describe('SpotOceanClient', () => {
  let mockAxios: MockedAxiosInstance;
  let client: SpotOceanClient;

  beforeEach(() => {
    mockAxios = axiosMock;
    client = new SpotOceanClient(config, logger);
  });

  it('should fetch ocean clusters', async () => {
    mockAxios.get.mockResolvedValue({ data: mockClusters });
    const clusters = await client.getOceanClusters();
    expect(clusters).toEqual(mockClusters);
  });
});
```

### React Component Testing
```typescript
describe('CostSummaryCard', () => {
  it('should render cost data', async () => {
    render(<CostSummaryCard costProvider={mockProvider} />);
    
    await waitFor(() => {
      expect(screen.getByText('$1,250.75')).toBeInTheDocument();
    });
  });

  it('should handle loading states', () => {
    render(<CostSummaryCard costProvider={mockProvider} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});
```

### Provider Testing
```typescript
describe('SpotOceanEntityProvider', () => {
  it('should discover entities from API', async () => {
    mockClient.getOceanClusters.mockResolvedValue(mockClusters);
    
    await provider.connect(mockConnection);
    
    expect(mockConnection.applyMutation).toHaveBeenCalledWith({
      type: 'full',
      entities: expect.arrayContaining([
        expect.objectContaining({
          kind: 'Resource',
          spec: { type: 'ocean-cluster' },
        }),
      ]),
    });
  });
});
```

### Async Testing
```typescript
it('should handle async operations', async () => {
  const promise = service.performAsyncOperation();
  
  // Test loading state
  expect(component.isLoading).toBe(true);
  
  const result = await promise;
  
  // Test completed state
  expect(result).toBeDefined();
  expect(component.isLoading).toBe(false);
});
```

### Error Handling Testing
```typescript
it('should handle API errors gracefully', async () => {
  mockClient.getOceanClusters.mockRejectedValue(new Error('API Error'));
  
  const logSpy = jest.spyOn(logger, 'error');
  
  await expect(provider.refresh()).rejects.toThrow('API Error');
  expect(logSpy).toHaveBeenCalledWith(
    expect.stringContaining('Failed to fetch'),
    expect.any(Object)
  );
});
```

## Mock Data Patterns

### Consistent Mock Objects
```typescript
// tests/fixtures/mockData.ts
export const mockOceanCluster = {
  id: 'o-12345',
  name: 'test-cluster',
  region: 'us-east-1',
  capacity: { min: 1, max: 20, target: 10 },
  // ... consistent structure
};

export const mockCostAttribution = [
  {
    resourceId: 'o-12345',
    team: 'backend',
    dailyCost: 75.50,
    // ... consistent structure
  },
];
```

### Factory Functions
```typescript
export const createMockCluster = (overrides = {}) => ({
  ...mockOceanCluster,
  ...overrides,
});

export const createMockCostData = (count: number) => 
  Array.from({ length: count }, (_, i) => ({
    ...mockCostAttribution[0],
    resourceId: `resource-${i}`,
    dailyCost: i * 10,
  }));
```

## Continuous Integration

### GitHub Actions
```yaml
name: Test Suite
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'yarn'
      
      - run: yarn install --frozen-lockfile
      - run: yarn lint
      - run: yarn test --coverage
      - run: yarn build
      
      - uses: codecov/codecov-action@v3
        with:
          file: ./coverage/lcov.info
```

### Pre-commit Hooks
```bash
#!/bin/sh
# .husky/pre-commit
yarn lint-staged
yarn test --watchAll=false --passWithNoTests
```

## Performance Testing

### Component Performance
```typescript
it('should render efficiently with large datasets', () => {
  const largeCostData = createMockCostData(1000);
  
  const { rerender } = render(
    <CostAttributionTable data={largeCostData} />
  );
  
  expect(screen.getAllByRole('row')).toHaveLength(21); // 20 + header
  
  // Test re-render performance
  const start = performance.now();
  rerender(<CostAttributionTable data={largeCostData} />);
  const end = performance.now();
  
  expect(end - start).toBeLessThan(100); // Should re-render in <100ms
});
```

### Memory Testing
```typescript
it('should not cause memory leaks', () => {
  const { unmount } = render(<ComponentWithSubscriptions />);
  
  // Verify cleanup
  unmount();
  
  // Check for remaining timers/subscriptions
  expect(jest.getTimerCount()).toBe(0);
});
```

## Debugging Tests

### Debug Mode
```bash
yarn test --verbose --detectOpenHandles
```

### Single Test Debugging
```bash
yarn test --testNamePattern="should optimize cluster configuration"
```

### VS Code Configuration
```json
{
  "type": "node",
  "request": "launch",
  "name": "Jest Tests",
  "program": "${workspaceFolder}/node_modules/.bin/jest",
  "args": ["--runInBand"],
  "console": "integratedTerminal",
  "internalConsoleOptions": "neverOpen"
}
```

## Best Practices

### Test Naming
- Use descriptive test names that explain behavior
- Group related tests with `describe` blocks
- Use consistent naming patterns

### Test Organization
- One test file per source file
- Group tests by functionality
- Include integration tests for complex interactions

### Mock Management
- Create reusable mocks in shared fixtures
- Reset mocks between tests
- Mock at the appropriate abstraction level

### Async Testing
- Always use `await` or return promises
- Use `waitFor` for DOM updates
- Test both success and error cases

### Coverage Goals
- Aim for meaningful tests, not just coverage percentage
- Test edge cases and error conditions
- Include accessibility and performance tests

## Troubleshooting

### Common Issues
1. **Tests timeout**: Increase Jest timeout or fix infinite loops
2. **Mock not working**: Ensure mocks are hoisted properly
3. **DOM not updating**: Use `waitFor` for async updates
4. **Memory leaks**: Clean up subscriptions and timers

### Debug Commands
```bash
# Run with debugging info
yarn test --verbose --detectOpenHandles --forceExit

# Run specific test file
yarn test SpotOceanClient.test.ts

# Run in watch mode with coverage
yarn test --watch --coverage
```

This comprehensive testing setup ensures reliable, maintainable code with excellent coverage across all provider functionality.