import { Command } from 'commander';
import { StorageService } from '../core/storage';
import { Logger } from '../utils/logger';
import { SessionManager } from '../utils/sessionManager';

export const dropCommand = new Command('drop')
  .description('Remove a factor from an existing item')
  .argument('<itemId>', 'The ID of the item')
  .argument('<factor>', 'The factor to remove')
  .action(async (itemId: string, factor: string) => {
    if (!(await SessionManager.isLoggedIn())) {
      Logger.client.error('Authentication required. Please login first.');
      return;
    }
    
    try {
      // Retrieve the existing item
      const item = await StorageService.getItem(`items.${itemId}`);
      if (!item) {
        Logger.client.error(`Item ${itemId} not found.`);
        return;
      }

      // Check if metadata and factors exist
      if (!item.metadata || !item.metadata.factors) {
        Logger.client.error(`No factors found for item ${itemId}.`);
        return;
      }

      // Find and remove the factor
      const factorIndex = item.metadata.factors.findIndex(f => f.content === factor);
      if (factorIndex === -1) {
        Logger.client.error(`Factor "${factor}" not found in item ${itemId}.`);
        return;
      }

      item.metadata.factors.splice(factorIndex, 1);

      // Save the updated item
      await StorageService.storeItem(item, `items.${itemId}`);

      Logger.client.success(`Factor "${factor}" removed from item ${itemId} successfully.`);
    } catch (error) {
      Logger.client.error(`Failed to remove factor from item: ${error}`);
    }
  });