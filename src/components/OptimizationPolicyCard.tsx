import React, { useState } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControlLabel,
  Switch,
  Grid,
  IconButton,
  Collapse,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import ExpandMoreIcon from '@material-ui/icons/ExpandMore';
import EditIcon from '@material-ui/icons/Edit';
import SaveIcon from '@material-ui/icons/Save';
import CancelIcon from '@material-ui/icons/Cancel';
import { OptimizationPolicy } from '../optimization/ResourceOptimizer';

const useStyles = makeStyles(theme => ({
  card: {
    marginBottom: theme.spacing(2),
  },
  environmentHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing(1),
  },
  environmentName: {
    textTransform: 'capitalize',
    fontWeight: 'bold',
  },
  policyDetails: {
    marginTop: theme.spacing(1),
  },
  limitItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing(0.5, 0),
  },
  expandButton: {
    transform: 'rotate(0deg)',
    transition: theme.transitions.create('transform', {
      duration: theme.transitions.duration.shortest,
    }),
  },
  expandButtonOpen: {
    transform: 'rotate(180deg)',
  },
  instanceTypeChip: {
    margin: theme.spacing(0.25),
  },
  formField: {
    marginBottom: theme.spacing(2),
  },
}));

interface OptimizationPolicyCardProps {
  policy: OptimizationPolicy;
  onUpdate?: (updatedPolicy: OptimizationPolicy) => void;
  onDelete?: (environment: string) => void;
  isEditable?: boolean;
}

export const OptimizationPolicyCard: React.FC<OptimizationPolicyCardProps> = ({
  policy,
  onUpdate,
  onDelete,
  isEditable = true,
}) => {
  const classes = useStyles();
  const [expanded, setExpanded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editPolicy, setEditPolicy] = useState<OptimizationPolicy>(policy);

  const handleExpandClick = () => {
    setExpanded(!expanded);
  };

  const handleEditClick = () => {
    setEditPolicy({ ...policy });
    setIsEditing(true);
  };

  const handleSave = () => {
    onUpdate?.(editPolicy);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditPolicy({ ...policy });
    setIsEditing(false);
  };

  const getEnvironmentColor = (env: string) => {
    switch (env.toLowerCase()) {
      case 'prod':
      case 'production':
        return 'secondary';
      case 'staging':
      case 'stage':
        return 'primary';
      case 'dev':
      case 'development':
        return 'default';
      case 'test':
      case 'testing':
        return 'default';
      default:
        return 'default';
    }
  };

  const formatInstanceTypes = (types: string[]) => {
    if (types.length === 1 && types[0] === '*') {
      return 'All instance types allowed';
    }
    return types.slice(0, 3).join(', ') + (types.length > 3 ? ` (+${types.length - 3} more)` : '');
  };

  return (
    <>
      <Card className={classes.card}>
        <CardContent>
          <Box className={classes.environmentHeader}>
            <Box display="flex" alignItems="center" gap={2}>
              <Typography variant="h6" className={classes.environmentName}>
                {policy.environment}
              </Typography>
              <Chip
                label={policy.environment}
                size="small"
                color={getEnvironmentColor(policy.environment) as any}
              />
              <Chip
                label={policy.autoApply ? 'Auto-Apply' : 'Manual'}
                size="small"
                variant="outlined"
                color={policy.autoApply ? 'primary' : 'default'}
              />
              <Chip
                label={policy.requiresApproval ? 'Requires Approval' : 'No Approval'}
                size="small"
                variant="outlined"
                color={policy.requiresApproval ? 'secondary' : 'primary'}
              />
            </Box>
            <Box>
              {isEditable && (
                <IconButton size="small" onClick={handleEditClick}>
                  <EditIcon />
                </IconButton>
              )}
              <IconButton
                className={`${classes.expandButton} ${expanded ? classes.expandButtonOpen : ''}`}
                onClick={handleExpandClick}
                size="small"
              >
                <ExpandMoreIcon />
              </IconButton>
            </Box>
          </Box>

          {/* Summary view */}
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={3}>
              <Box className={classes.limitItem}>
                <Typography variant="body2" color="textSecondary">
                  Max Instances:
                </Typography>
                <Typography variant="body2" style={{ fontWeight: 'medium' }}>
                  {policy.resourceLimits.maxInstanceCount}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Box className={classes.limitItem}>
                <Typography variant="body2" color="textSecondary">
                  Max CPU:
                </Typography>
                <Typography variant="body2" style={{ fontWeight: 'medium' }}>
                  {policy.resourceLimits.maxCpuCores} cores
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Box className={classes.limitItem}>
                <Typography variant="body2" color="textSecondary">
                  Max Memory:
                </Typography>
                <Typography variant="body2" style={{ fontWeight: 'medium' }}>
                  {policy.resourceLimits.maxMemoryGb} GB
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Box className={classes.limitItem}>
                <Typography variant="body2" color="textSecondary">
                  Min Spot %:
                </Typography>
                <Typography variant="body2" style={{ fontWeight: 'medium' }}>
                  {policy.resourceLimits.spotPercentageMin}%
                </Typography>
              </Box>
            </Grid>
          </Grid>

          {/* Expanded details */}
          <Collapse in={expanded} timeout="auto" unmountOnExit>
            <Box className={classes.policyDetails}>
              <Typography variant="subtitle2" gutterBottom>
                Allowed Instance Types:
              </Typography>
              <Box mb={2}>
                {policy.resourceLimits.allowedInstanceTypes.map((type, index) => (
                  <Chip
                    key={index}
                    label={type}
                    size="small"
                    className={classes.instanceTypeChip}
                    variant="outlined"
                  />
                ))}
              </Box>

              <Typography variant="body2" color="textSecondary">
                This policy will be automatically applied to resources deployed to the{' '}
                <strong>{policy.environment}</strong> environment.
                {policy.autoApply && ' Changes will be applied automatically.'}
                {policy.requiresApproval && ' Manual approval is required for optimizations.'}
              </Typography>
            </Box>
          </Collapse>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditing} onClose={handleCancel} maxWidth="md" fullWidth>
        <DialogTitle>Edit Policy for {policy.environment}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField
                className={classes.formField}
                label="Max CPU Cores"
                type="number"
                fullWidth
                value={editPolicy.resourceLimits.maxCpuCores}
                onChange={(e) => setEditPolicy({
                  ...editPolicy,
                  resourceLimits: {
                    ...editPolicy.resourceLimits,
                    maxCpuCores: parseInt(e.target.value),
                  },
                })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                className={classes.formField}
                label="Max Memory (GB)"
                type="number"
                fullWidth
                value={editPolicy.resourceLimits.maxMemoryGb}
                onChange={(e) => setEditPolicy({
                  ...editPolicy,
                  resourceLimits: {
                    ...editPolicy.resourceLimits,
                    maxMemoryGb: parseInt(e.target.value),
                  },
                })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                className={classes.formField}
                label="Max Instance Count"
                type="number"
                fullWidth
                value={editPolicy.resourceLimits.maxInstanceCount}
                onChange={(e) => setEditPolicy({
                  ...editPolicy,
                  resourceLimits: {
                    ...editPolicy.resourceLimits,
                    maxInstanceCount: parseInt(e.target.value),
                  },
                })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                className={classes.formField}
                label="Min Spot Percentage"
                type="number"
                fullWidth
                value={editPolicy.resourceLimits.spotPercentageMin}
                onChange={(e) => setEditPolicy({
                  ...editPolicy,
                  resourceLimits: {
                    ...editPolicy.resourceLimits,
                    spotPercentageMin: parseInt(e.target.value),
                  },
                })}
                inputProps={{ min: 0, max: 100 }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                className={classes.formField}
                label="Allowed Instance Types (comma-separated)"
                fullWidth
                multiline
                rows={3}
                value={editPolicy.resourceLimits.allowedInstanceTypes.join(', ')}
                onChange={(e) => setEditPolicy({
                  ...editPolicy,
                  resourceLimits: {
                    ...editPolicy.resourceLimits,
                    allowedInstanceTypes: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                  },
                })}
                helperText="Use * for wildcards, e.g., 't3.*' for all t3 instance types"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={editPolicy.autoApply}
                    onChange={(e) => setEditPolicy({
                      ...editPolicy,
                      autoApply: e.target.checked,
                    })}
                    color="primary"
                  />
                }
                label="Auto-Apply Optimizations"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={editPolicy.requiresApproval}
                    onChange={(e) => setEditPolicy({
                      ...editPolicy,
                      requiresApproval: e.target.checked,
                    })}
                    color="primary"
                  />
                }
                label="Requires Approval"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancel} startIcon={<CancelIcon />}>
            Cancel
          </Button>
          <Button onClick={handleSave} color="primary" startIcon={<SaveIcon />}>
            Save Policy
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};