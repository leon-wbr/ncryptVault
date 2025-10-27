import { Command } from 'commander';
import { StorageService } from '../utils';
import { Logger } from '../utils/logger';
import { SessionManager } from '../utils/sessionManager';

export const listCommand = new Command('list')
  .description('List all stored secrets')
  .action(async () => {
    if (!(await SessionManager.isLoggedIn())) {
      Logger.client.error('Authentication required. Please login first.');
      return;
    }
    const currentSession = await SessionManager.getCurrentSession();
    if (!currentSession) {
      Logger.client.error("No active session found.");
      return;
    }

    // @todo User access control
    const items = await StorageService.listItems(`items`);

    if (items.length === 0) {
      Logger.client.info('No items found.');
      return;
    }

    Logger.client.info('Stored items:');
    items.forEach((item: any) => {
      Logger.client.info(`- ID: ${item.id}, Created: ${new Date(item.createdAt).toISOString()}`);
    });
  });