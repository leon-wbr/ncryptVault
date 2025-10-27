#!/usr/bin/env node

import { Command } from 'commander';
import * as dotenv from 'dotenv';
import { initCommand } from './commands/init';
import { registerCommand } from './commands/register';
import { loginCommand } from './commands/login';
import { logoutCommand } from './commands/logout';
import { putCommand } from './commands/put';
import { getCommand } from './commands/get';
import { listCommand } from './commands/list';
import { wrapCommand } from './commands/wrap';
import { dropCommand } from './commands/drop';
import { recoveryCommand } from './commands/recovery';

dotenv.config();

const program = new Command();

program
  .name('ncryptvault')
  .description('A CLI tool for NcryptVault - Secure vault management with Nostr integration')
  .version('0.1.0');

program.addCommand(initCommand);
program.addCommand(registerCommand);
program.addCommand(loginCommand);
program.addCommand(logoutCommand);
program.addCommand(listCommand);
program.addCommand(getCommand);
program.addCommand(putCommand);
program.addCommand(recoveryCommand);
program.addCommand(wrapCommand);
program.addCommand(dropCommand);

program.parse();