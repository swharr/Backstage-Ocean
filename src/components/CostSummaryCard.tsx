import React from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  Grid,
  LinearProgress,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import { TeamCostSummary, ServiceCostSummary } from '../client/SpotOceanClient';

const useStyles = makeStyles(theme => ({
  card: {
    minHeight: 200,
  },
  costAmount: {
    fontWeight: 'bold',
    color: theme.palette.primary.main,
  },
  savingsAmount: {
    fontWeight: 'bold',
    color: theme.palette.success.main,
  },
  breakdown: {
    marginTop: theme.spacing(2),
  },
  progressContainer: {
    marginBottom: theme.spacing(1),
  },
  progressLabel: {
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: theme.spacing(0.5),
  },
}));

interface CostSummaryCardProps {
  data: TeamCostSummary | ServiceCostSummary;
  type: 'team' | 'service';
}

export const CostSummaryCard: React.FC<CostSummaryCardProps> = ({
  data,
  type,
}) => {
  const classes = useStyles();

  const getName = () => {
    return 'team' in data ? data.team : data.service;
  };

  const getTitle = () => {
    return type === 'team' ? `Team: ${getName()}` : `Service: ${getName()}`;
  };

  const getSubtitle = () => {
    if (type === 'service' && 'teams' in data) {
      const teams = data.teams;
      if (teams.length === 1) {
        return `Owned by: ${teams[0]}`;
      } else if (teams.length > 1) {
        return `Shared by ${teams.length} teams: ${teams.slice(0, 2).join(', ')}${teams.length > 2 ? '...' : ''}`;
      }
    }
    return `${data.resources.length} resources`;
  };

  const getTotalSavings = () => {
    return data.resources.reduce((total, resource) => {
      return total + (resource.spotSavings || 0);
    }, 0);
  };

  const getBreakdownPercentages = () => {
    const total = data.totalCost;
    return {
      compute: (data.breakdown.compute / total) * 100,
      storage: (data.breakdown.storage / total) * 100,
      network: (data.breakdown.network / total) * 100,
    };
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: data.currency,
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const percentages = getBreakdownPercentages();
  const totalSavings = getTotalSavings();

  return (
    <Card className={classes.card}>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          {getTitle()}
        </Typography>
        <Typography variant="body2" color="textSecondary" gutterBottom>
          {getSubtitle()}
        </Typography>
        <Typography variant="body2" color="textSecondary" gutterBottom>
          Period: {formatDate(data.period.start)} - {formatDate(data.period.end)}
        </Typography>

        <Box mt={2}>
          <Typography variant="h4" className={classes.costAmount}>
            {formatCurrency(data.totalCost)}
          </Typography>
          {totalSavings > 0 && (
            <Typography variant="body1" className={classes.savingsAmount}>
              Savings: {formatCurrency(totalSavings)}
            </Typography>
          )}
        </Box>

        <Box className={classes.breakdown}>
          <Typography variant="subtitle2" gutterBottom>
            Cost Breakdown
          </Typography>
          
          <Box className={classes.progressContainer}>
            <Box className={classes.progressLabel}>
              <Typography variant="body2">
                Compute ({percentages.compute.toFixed(1)}%)
              </Typography>
              <Typography variant="body2">
                {formatCurrency(data.breakdown.compute)}
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={percentages.compute}
              color="primary"
            />
          </Box>

          <Box className={classes.progressContainer}>
            <Box className={classes.progressLabel}>
              <Typography variant="body2">
                Storage ({percentages.storage.toFixed(1)}%)
              </Typography>
              <Typography variant="body2">
                {formatCurrency(data.breakdown.storage)}
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={percentages.storage}
              color="secondary"
            />
          </Box>

          <Box className={classes.progressContainer}>
            <Box className={classes.progressLabel}>
              <Typography variant="body2">
                Network ({percentages.network.toFixed(1)}%)
              </Typography>
              <Typography variant="body2">
                {formatCurrency(data.breakdown.network)}
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={percentages.network}
            />
          </Box>
        </Box>

        <Box mt={2}>
          <Grid container spacing={1}>
            {type === 'service' && 'teams' in data && data.teams.map(team => (
              <Grid item key={team}>
                <Chip
                  label={team}
                  size="small"
                  variant="outlined"
                />
              </Grid>
            ))}
            <Grid item>
              <Chip
                label={`${data.resources.length} resources`}
                size="small"
                color="primary"
              />
            </Grid>
          </Grid>
        </Box>
      </CardContent>
    </Card>
  );
};