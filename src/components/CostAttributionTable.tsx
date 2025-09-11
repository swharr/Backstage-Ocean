import React, { useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Paper,
  Chip,
  Typography,
  Box,
  TextField,
  InputAdornment,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import SearchIcon from '@material-ui/icons/Search';
import { CostAttribution } from '../client/SpotOceanClient';

const useStyles = makeStyles(theme => ({
  paper: {
    width: '100%',
    marginBottom: theme.spacing(2),
  },
  table: {
    minWidth: 750,
  },
  visuallyHidden: {
    border: 0,
    clip: 'rect(0 0 0 0)',
    height: 1,
    margin: -1,
    overflow: 'hidden',
    padding: 0,
    position: 'absolute',
    top: 20,
    width: 1,
  },
  filters: {
    display: 'flex',
    gap: theme.spacing(2),
    padding: theme.spacing(2),
    borderBottom: `1px solid ${theme.palette.divider}`,
  },
  costCell: {
    fontWeight: 'bold',
  },
  savingsCell: {
    color: theme.palette.success.main,
    fontWeight: 'bold',
  },
  resourceTypeChip: {
    minWidth: 120,
  },
}));

interface CostAttributionTableProps {
  data: CostAttribution[];
  title?: string;
}

type SortField = keyof CostAttribution | 'costs.total' | 'usageMetrics.spotSavings';
type SortDirection = 'asc' | 'desc';

export const CostAttributionTable: React.FC<CostAttributionTableProps> = ({
  data,
  title = 'Cost Attribution',
}) => {
  const classes = useStyles();
  const [sortField, setSortField] = useState<SortField>('costs.total');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [searchTerm, setSearchTerm] = useState('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState<string>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const getValue = (item: CostAttribution, field: SortField): any => {
    switch (field) {
      case 'costs.total':
        return item.costs.total;
      case 'usageMetrics.spotSavings':
        return item.usageMetrics.spotSavings || 0;
      default:
        return item[field as keyof CostAttribution];
    }
  };

  const filteredAndSortedData = React.useMemo(() => {
    let filtered = data;

    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter(item =>
        item.resourceName.toLowerCase().includes(searchLower) ||
        item.resourceId.toLowerCase().includes(searchLower) ||
        item.team?.toLowerCase().includes(searchLower) ||
        item.service?.toLowerCase().includes(searchLower)
      );
    }

    if (resourceTypeFilter !== 'all') {
      filtered = filtered.filter(item => item.resourceType === resourceTypeFilter);
    }

    if (teamFilter !== 'all') {
      filtered = filtered.filter(item => item.team === teamFilter);
    }

    const sorted = [...filtered].sort((a, b) => {
      const aValue = getValue(a, sortField);
      const bValue = getValue(b, sortField);
      
      if (aValue < bValue) {
        return sortDirection === 'asc' ? -1 : 1;
      }
      if (aValue > bValue) {
        return sortDirection === 'asc' ? 1 : -1;
      }
      return 0;
    });

    return sorted;
  }, [data, searchTerm, resourceTypeFilter, teamFilter, sortField, sortDirection]);

  const formatCurrency = (amount: number, currency: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const getResourceTypeColor = (type: string) => {
    switch (type) {
      case 'ocean-cluster':
        return 'primary';
      case 'elastigroup':
        return 'secondary';
      case 'launch-spec':
        return 'default';
      default:
        return 'default';
    }
  };

  const uniqueResourceTypes = [...new Set(data.map(item => item.resourceType))];
  const uniqueTeams = [...new Set(data.map(item => item.team).filter(Boolean))];

  return (
    <Paper className={classes.paper}>
      <Box className={classes.filters}>
        <TextField
          variant="outlined"
          size="small"
          placeholder="Search resources, teams, services..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
          style={{ minWidth: 250 }}
        />
        
        <FormControl variant="outlined" size="small" style={{ minWidth: 150 }}>
          <InputLabel>Resource Type</InputLabel>
          <Select
            value={resourceTypeFilter}
            onChange={(e) => setResourceTypeFilter(e.target.value as string)}
            label="Resource Type"
          >
            <MenuItem value="all">All Types</MenuItem>
            {uniqueResourceTypes.map(type => (
              <MenuItem key={type} value={type}>
                {type}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl variant="outlined" size="small" style={{ minWidth: 120 }}>
          <InputLabel>Team</InputLabel>
          <Select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value as string)}
            label="Team"
          >
            <MenuItem value="all">All Teams</MenuItem>
            {uniqueTeams.map(team => (
              <MenuItem key={team} value={team}>
                {team}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <TableContainer>
        <Table className={classes.table}>
          <TableHead>
            <TableRow>
              <TableCell>
                <TableSortLabel
                  active={sortField === 'resourceName'}
                  direction={sortField === 'resourceName' ? sortDirection : 'asc'}
                  onClick={() => handleSort('resourceName')}
                >
                  Resource
                </TableSortLabel>
              </TableCell>
              <TableCell>Type</TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortField === 'costs.total'}
                  direction={sortField === 'costs.total' ? sortDirection : 'asc'}
                  onClick={() => handleSort('costs.total')}
                >
                  Total Cost
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortField === 'usageMetrics.spotSavings'}
                  direction={sortField === 'usageMetrics.spotSavings' ? sortDirection : 'asc'}
                  onClick={() => handleSort('usageMetrics.spotSavings')}
                >
                  Spot Savings
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortField === 'team'}
                  direction={sortField === 'team' ? sortDirection : 'asc'}
                  onClick={() => handleSort('team')}
                >
                  Team
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortField === 'service'}
                  direction={sortField === 'service' ? sortDirection : 'asc'}
                  onClick={() => handleSort('service')}
                >
                  Service
                </TableSortLabel>
              </TableCell>
              <TableCell>Period</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredAndSortedData.map((row, index) => (
              <TableRow key={`${row.resourceId}-${index}`}>
                <TableCell>
                  <Typography variant="body2" style={{ fontWeight: 'medium' }}>
                    {row.resourceName}
                  </Typography>
                  <Typography variant="caption" color="textSecondary">
                    {row.resourceId}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Chip
                    label={row.resourceType}
                    size="small"
                    color={getResourceTypeColor(row.resourceType) as any}
                    className={classes.resourceTypeChip}
                  />
                </TableCell>
                <TableCell className={classes.costCell}>
                  {formatCurrency(row.costs.total, row.currency)}
                </TableCell>
                <TableCell className={classes.savingsCell}>
                  {row.usageMetrics.spotSavings 
                    ? formatCurrency(row.usageMetrics.spotSavings, row.currency)
                    : '-'
                  }
                  {row.usageMetrics.spotSavingsPercentage && (
                    <Typography variant="caption" display="block">
                      ({row.usageMetrics.spotSavingsPercentage.toFixed(1)}%)
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  {row.team ? (
                    <Chip label={row.team} size="small" variant="outlined" />
                  ) : (
                    <Typography variant="body2" color="textSecondary">-</Typography>
                  )}
                </TableCell>
                <TableCell>
                  {row.service ? (
                    <Chip label={row.service} size="small" variant="outlined" />
                  ) : (
                    <Typography variant="body2" color="textSecondary">-</Typography>
                  )}
                </TableCell>
                <TableCell>
                  <Typography variant="body2">
                    {formatDate(row.period.start)} - {formatDate(row.period.end)}
                  </Typography>
                </TableCell>
              </TableRow>
            ))}
            {filteredAndSortedData.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} align="center">
                  <Typography variant="body2" color="textSecondary">
                    No cost data found
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
};