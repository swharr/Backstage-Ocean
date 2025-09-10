import { SpotOceanClient } from '../src/client/SpotOceanClient';
import * as winston from 'winston';
import * as dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

async function testSpotOceanIntegration() {
  // Create a logger
  const logger = winston.createLogger({
    level: 'info',
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.printf(({ timestamp, level, message }) => {
        return `${timestamp} [${level.toUpperCase()}]: ${message}`;
      })
    ),
    transports: [new winston.transports.Console()],
  });

  // Configuration from environment variables
  const config = {
    baseUrl: process.env.SPOT_BASE_URL || 'https://api.spotinst.io',
    accountId: process.env.SPOT_ACCOUNT_ID || '',
    token: process.env.SPOT_API_TOKEN || '',
  };

  if (!config.accountId || !config.token) {
    logger.error('Missing required environment variables: SPOT_ACCOUNT_ID and SPOT_API_TOKEN');
    logger.info('Please create a .env file with:');
    logger.info('SPOT_ACCOUNT_ID=your-account-id');
    logger.info('SPOT_API_TOKEN=your-api-token');
    process.exit(1);
  }

  // Create the client
  const client = new SpotOceanClient(config, logger);

  try {
    // Test connection
    logger.info('Testing connection to Spot Ocean API...');
    const isConnected = await client.testConnection();
    
    if (!isConnected) {
      logger.error('Failed to connect to Spot Ocean API. Please check your credentials.');
      process.exit(1);
    }
    
    logger.info('✅ Successfully connected to Spot Ocean API');

    // Fetch Ocean clusters
    logger.info('\n📦 Fetching Ocean clusters...');
    const clusters = await client.getOceanClusters();
    
    if (clusters.length === 0) {
      logger.warn('No Ocean clusters found');
    } else {
      logger.info(`Found ${clusters.length} Ocean cluster(s):`);
      
      for (const cluster of clusters) {
        logger.info(`\n  Cluster: ${cluster.name}`);
        logger.info(`    ID: ${cluster.id}`);
        logger.info(`    Region: ${cluster.region}`);
        logger.info(`    Controller Cluster ID: ${cluster.controllerClusterId}`);
        
        // Fetch launch specs for this cluster
        try {
          const launchSpecs = await client.getLaunchSpecs(cluster.id);
          if (launchSpecs.length > 0) {
            logger.info(`    Launch Specs (${launchSpecs.length}):`);
            for (const spec of launchSpecs) {
              logger.info(`      - ${spec.name} (${spec.id})`);
            }
          }
        } catch (error) {
          logger.warn(`    Failed to fetch launch specs: ${error}`);
        }
      }
    }

    // Fetch Elastigroups
    logger.info('\n🔧 Fetching Elastigroups...');
    const elastigroups = await client.getElastigroups();
    
    if (elastigroups.length === 0) {
      logger.warn('No Elastigroups found');
    } else {
      logger.info(`Found ${elastigroups.length} Elastigroup(s):`);
      
      for (const group of elastigroups) {
        logger.info(`\n  Elastigroup: ${group.name}`);
        logger.info(`    ID: ${group.id}`);
        logger.info(`    Region: ${group.region}`);
        logger.info(`    Capacity: min=${group.capacity.minimum}, target=${group.capacity.target}, max=${group.capacity.maximum}`);
      }
    }

    logger.info('\n✅ Integration test completed successfully!');
    
  } catch (error) {
    logger.error(`Integration test failed: ${error}`);
    process.exit(1);
  }
}

// Run the test
testSpotOceanIntegration().catch(console.error);