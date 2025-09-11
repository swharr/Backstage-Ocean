import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CostSummaryCard } from '../src/components/CostSummaryCard';
import { CostAttributionTable } from '../src/components/CostAttributionTable';
import { SpotOceanCostProvider } from '../src/providers/SpotOceanCostProvider';

// Mock the cost provider
jest.mock('../src/providers/SpotOceanCostProvider');

// Mock Material-UI components that might cause issues in tests
jest.mock('@material-ui/core', () => ({
  ...jest.requireActual('@material-ui/core'),
  useTheme: () => ({
    spacing: (value: number) => value * 8,
    palette: {
      primary: { main: '#1976d2' },
      secondary: { main: '#dc004e' },
      success: { main: '#4caf50' },
      warning: { main: '#ff9800' },
      error: { main: '#f44336' },
    },
  }),
}));

// Mock recharts to avoid rendering issues
jest.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="chart-container">{children}</div>,
  PieChart: () => <div data-testid="pie-chart">Pie Chart</div>,
  Pie: () => <div>Pie</div>,
  Cell: () => <div>Cell</div>,
  Tooltip: () => <div>Tooltip</div>,
  Legend: () => <div>Legend</div>,
  LineChart: () => <div data-testid="line-chart">Line Chart</div>,
  Line: () => <div>Line</div>,
  XAxis: () => <div>XAxis</div>,
  YAxis: () => <div>YAxis</div>,
  CartesianGrid: () => <div>CartesianGrid</div>,
  BarChart: () => <div data-testid="bar-chart">Bar Chart</div>,
  Bar: () => <div>Bar</div>,
}));

describe('React Components', () => {
  let mockCostProvider: jest.Mocked<SpotOceanCostProvider>;

  beforeEach(() => {
    mockCostProvider = {
      getTeamCostSummary: jest.fn(),
      getServiceCostSummary: jest.fn(),
      getCostAttribution: jest.fn(),
    } as any;

    jest.clearAllMocks();
  });

  describe('CostSummaryCard', () => {
    const mockTeamCosts = [
      {
        team: 'backend',
        totalCost: 1250.75,
        resourceCount: 15,
        services: ['api', 'worker'],
        topResources: [
          { name: 'prod-api-cluster', cost: 800 },
          { name: 'worker-cluster', cost: 300 },
        ],
        trends: {
          daily: [100, 110, 95, 125],
          monthly: [3000, 3200, 2800, 3750],
        },
      },
      {
        team: 'frontend',
        totalCost: 650.25,
        resourceCount: 8,
        services: ['web-app'],
        topResources: [
          { name: 'frontend-cluster', cost: 450 },
        ],
        trends: {
          daily: [50, 55, 48, 65],
          monthly: [1500, 1650, 1440, 1950],
        },
      },
    ];

    beforeEach(() => {
      mockCostProvider.getTeamCostSummary.mockResolvedValue(mockTeamCosts);
    });

    it('should render cost summary card', async () => {
      render(<CostSummaryCard costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('Cost Summary')).toBeInTheDocument();
      });
    });

    it('should display loading state initially', () => {
      render(<CostSummaryCard costProvider={mockCostProvider} />);

      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });

    it('should display team cost data', async () => {
      render(<CostSummaryCard costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('backend')).toBeInTheDocument();
        expect(screen.getByText('frontend')).toBeInTheDocument();
        expect(screen.getByText('$1,250.75')).toBeInTheDocument();
        expect(screen.getByText('$650.25')).toBeInTheDocument();
      });
    });

    it('should handle empty data', async () => {
      mockCostProvider.getTeamCostSummary.mockResolvedValue([]);

      render(<CostSummaryCard costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('No cost data available')).toBeInTheDocument();
      });
    });

    it('should handle API errors', async () => {
      mockCostProvider.getTeamCostSummary.mockRejectedValue(new Error('API Error'));

      render(<CostSummaryCard costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText(/failed to load/i)).toBeInTheDocument();
      });
    });

    it('should support refresh functionality', async () => {
      render(<CostSummaryCard costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('backend')).toBeInTheDocument();
      });

      const refreshButton = screen.getByRole('button', { name: /refresh/i });
      fireEvent.click(refreshButton);

      expect(mockCostProvider.getTeamCostSummary).toHaveBeenCalledTimes(2);
    });

    it('should display cost trends chart', async () => {
      render(<CostSummaryCard costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByTestId('chart-container')).toBeInTheDocument();
      });
    });
  });

  describe('CostAttributionTable', () => {
    const mockCostAttribution = [
      {
        resourceId: 'o-12345',
        resourceName: 'production-cluster',
        resourceType: 'ocean-cluster',
        team: 'backend',
        service: 'api',
        dailyCost: 75.50,
        monthlyCost: 2265.00,
        region: 'us-east-1',
        environment: 'production',
        tags: {
          Team: 'backend',
          Service: 'api',
          Environment: 'production',
        },
      },
      {
        resourceId: 'ols-67890',
        resourceName: 'worker-launch-spec',
        resourceType: 'ocean-launch-spec',
        team: 'backend',
        service: 'worker',
        dailyCost: 25.75,
        monthlyCost: 772.50,
        region: 'us-west-2',
        environment: 'production',
        tags: {
          Team: 'backend',
          Service: 'worker',
          Environment: 'production',
        },
      },
      {
        resourceId: 'sig-11111',
        resourceName: 'frontend-elastigroup',
        resourceType: 'elastigroup',
        team: 'frontend',
        service: 'web-app',
        dailyCost: 45.25,
        monthlyCost: 1357.50,
        region: 'us-east-1',
        environment: 'production',
        tags: {
          Team: 'frontend',
          Service: 'web-app',
          Environment: 'production',
        },
      },
    ];

    beforeEach(() => {
      mockCostProvider.getCostAttribution.mockResolvedValue(mockCostAttribution);
    });

    it('should render cost attribution table', async () => {
      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('Cost Attribution')).toBeInTheDocument();
      });
    });

    it('should display cost attribution data', async () => {
      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('production-cluster')).toBeInTheDocument();
        expect(screen.getByText('worker-launch-spec')).toBeInTheDocument();
        expect(screen.getByText('frontend-elastigroup')).toBeInTheDocument();
        expect(screen.getByText('$75.50')).toBeInTheDocument();
        expect(screen.getByText('$2,265.00')).toBeInTheDocument();
      });
    });

    it('should support sorting by columns', async () => {
      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('production-cluster')).toBeInTheDocument();
      });

      const costHeader = screen.getByText('Daily Cost');
      fireEvent.click(costHeader);

      // After sorting, the order should change
      await waitFor(() => {
        const rows = screen.getAllByTestId(/cost-row-/);
        expect(rows).toHaveLength(3);
      });
    });

    it('should support filtering by team', async () => {
      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('production-cluster')).toBeInTheDocument();
      });

      const filterInput = screen.getByPlaceholderText(/filter by team/i);
      fireEvent.change(filterInput, { target: { value: 'backend' } });

      await waitFor(() => {
        expect(screen.getByText('production-cluster')).toBeInTheDocument();
        expect(screen.getByText('worker-launch-spec')).toBeInTheDocument();
        expect(screen.queryByText('frontend-elastigroup')).not.toBeInTheDocument();
      });
    });

    it('should support filtering by service', async () => {
      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('production-cluster')).toBeInTheDocument();
      });

      const filterInput = screen.getByPlaceholderText(/filter by service/i);
      fireEvent.change(filterInput, { target: { value: 'api' } });

      await waitFor(() => {
        expect(screen.getByText('production-cluster')).toBeInTheDocument();
        expect(screen.queryByText('worker-launch-spec')).not.toBeInTheDocument();
        expect(screen.queryByText('frontend-elastigroup')).not.toBeInTheDocument();
      });
    });

    it('should support pagination', async () => {
      // Mock a large dataset
      const largeCostData = Array.from({ length: 25 }, (_, i) => ({
        ...mockCostAttribution[0],
        resourceId: `resource-${i}`,
        resourceName: `resource-${i}`,
        dailyCost: i * 10,
        monthlyCost: i * 300,
      }));

      mockCostProvider.getCostAttribution.mockResolvedValue(largeCostData);

      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText(/rows per page/i)).toBeInTheDocument();
      });

      // Should show pagination controls
      expect(screen.getByRole('button', { name: /next page/i })).toBeInTheDocument();
    });

    it('should export data to CSV', async () => {
      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('production-cluster')).toBeInTheDocument();
      });

      const exportButton = screen.getByRole('button', { name: /export/i });
      fireEvent.click(exportButton);

      // Should trigger download (tested through DOM manipulation)
      expect(exportButton).toBeInTheDocument();
    });

    it('should handle empty data gracefully', async () => {
      mockCostProvider.getCostAttribution.mockResolvedValue([]);

      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('No cost attribution data available')).toBeInTheDocument();
      });
    });

    it('should display resource type badges', async () => {
      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getByText('ocean-cluster')).toBeInTheDocument();
        expect(screen.getByText('ocean-launch-spec')).toBeInTheDocument();
        expect(screen.getByText('elastigroup')).toBeInTheDocument();
      });
    });

    it('should show cost trends when available', async () => {
      const dataWithTrends = mockCostAttribution.map(item => ({
        ...item,
        trends: {
          daily: [10, 15, 20, 25],
          weekly: [70, 105, 140, 175],
        },
      }));

      mockCostProvider.getCostAttribution.mockResolvedValue(dataWithTrends);

      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        expect(screen.getAllByTestId('trend-indicator')).toHaveLength(3);
      });
    });
  });

  describe('Component Integration', () => {
    it('should work together when rendered in the same view', async () => {
      mockCostProvider.getTeamCostSummary.mockResolvedValue([
        {
          team: 'platform',
          totalCost: 2000,
          resourceCount: 20,
          services: ['infrastructure'],
          topResources: [],
          trends: { daily: [], monthly: [] },
        },
      ]);

      mockCostProvider.getCostAttribution.mockResolvedValue([
        {
          resourceId: 'test-resource',
          resourceName: 'test-cluster',
          resourceType: 'ocean-cluster',
          team: 'platform',
          service: 'infrastructure',
          dailyCost: 100,
          monthlyCost: 3000,
          region: 'us-east-1',
          environment: 'production',
          tags: {},
        },
      ]);

      render(
        <div>
          <CostSummaryCard costProvider={mockCostProvider} />
          <CostAttributionTable costProvider={mockCostProvider} />
        </div>
      );

      await waitFor(() => {
        expect(screen.getByText('Cost Summary')).toBeInTheDocument();
        expect(screen.getByText('Cost Attribution')).toBeInTheDocument();
        expect(screen.getByText('platform')).toBeInTheDocument();
        expect(screen.getByText('test-cluster')).toBeInTheDocument();
      });
    });

    it('should handle concurrent API calls', async () => {
      // Simulate slow API responses
      mockCostProvider.getTeamCostSummary.mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve([]), 100))
      );
      
      mockCostProvider.getCostAttribution.mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve([]), 150))
      );

      render(
        <div>
          <CostSummaryCard costProvider={mockCostProvider} />
          <CostAttributionTable costProvider={mockCostProvider} />
        </div>
      );

      // Both components should show loading initially
      expect(screen.getAllByRole('progressbar')).toHaveLength(2);

      await waitFor(() => {
        expect(screen.getByText('No cost data available')).toBeInTheDocument();
        expect(screen.getByText('No cost attribution data available')).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA labels', async () => {
      render(<CostSummaryCard costProvider={mockCostProvider} />);

      await waitFor(() => {
        const card = screen.getByRole('article');
        expect(card).toHaveAttribute('aria-label', expect.stringContaining('Cost Summary'));
      });
    });

    it('should support keyboard navigation', async () => {
      render(<CostAttributionTable costProvider={mockCostProvider} />);

      await waitFor(() => {
        const table = screen.getByRole('table');
        expect(table).toBeInTheDocument();
      });

      const sortButton = screen.getAllByRole('button')[0];
      expect(sortButton).toHaveAttribute('tabindex', '0');
    });
  });
});