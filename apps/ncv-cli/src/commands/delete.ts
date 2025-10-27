import { Command } from 'commander';
import { StorageService } from '../utils';
import { Logger } from '../utils/logger';
import { SessionManager } from '../utils/sessionManager';

export const deleteCommand = new Command('delete')
  .description('Delete a secret from the vault')
  .argument('<itemId>', 'The ID of the item to delete')
  .action(async (itemId) => {
    if (!(await SessionManager.isLoggedIn())) {
      Logger.client.error('Authentication required. Please login first.');
      return;
    }
    const currentSession = await SessionManager.getCurrentSession();
    if (!currentSession) {
      Logger.client.error("No active session found.");
      return;
    }
    await StorageService.deleteItem(`${currentSession.username}/${itemId}`);
    Logger.client.success(`Item ${itemId} deleted successfully.`);
  });