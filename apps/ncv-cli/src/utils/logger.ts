import chalk from "chalk";

interface LoggerConfig {
  colors: boolean;
  prefixes: boolean;
  timestamps: boolean;
}

export class Logger {
  private static config: LoggerConfig = {
    colors: chalk.level > 0,
    prefixes: true,
    timestamps: true,
  };

  /**
   * Configure the logger settings.
   */
  static configure(config: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Central logging function.
   */
  private static log(
    prefix: string,
    level: "info" | "error" | "success" | "warning",
    message: string
  ): void {
    const prefixStr = this.config.prefixes
      ? this.applyPrefixColor(level, prefix)
      : "";
    const timestamp = this.config.timestamps
      ? `[${new Date().toISOString()}]`
      : "";
    const coloredMessage = this.config.colors
      ? this.applyColor(level, message)
      : message;
    console.log(`${timestamp} ${prefixStr} ${coloredMessage}`.trim());
  }

  /**
   * Client logger instance.
   */
  static get client() {
    return {
      info: (message: string) => this.log("client", "info", message),
      error: (message: string) => this.log("client", "error", message),
      success: (message: string) => this.log("client", "success", message),
      warning: (message: string) => this.log("client", "warning", message),
    };
  }

  /**
   * Server logger instance.
   */
  static get server() {
    return {
      info: (message: string) => this.log("server", "info", message),
      error: (message: string) => this.log("server", "error", message),
      success: (message: string) => this.log("server", "success", message),
      warning: (message: string) => this.log("server", "warning", message),
    };
  }

  /**
   * Applies background color styling to prefixes, considering log level.
   */
  private static applyPrefixColor(
    level: "info" | "error" | "success" | "warning",
    prefix: string
  ): string {
    switch (prefix) {
      case "client":
        switch (level) {
          case "error":
            return chalk.bgRed.white(`[${prefix}]`);
          case "success":
            return chalk.bgGreen.white(`[${prefix}]`);
          case "warning":
            return chalk.bgYellow.black(`[${prefix}]`);
          default:
            return chalk.bgBlue.white(`[${prefix}]`);
        }
      case "server":
        switch (level) {
          case "error":
            return chalk.bgRed.white(`[${prefix}]`);
          case "success":
            return chalk.bgGreen.white(`[${prefix}]`);
          case "warning":
            return chalk.bgYellow.black(`[${prefix}]`);
          default:
            return chalk.bgGreen.white(`[${prefix}]`);
        }
      default:
        return `[${prefix}]`;
    }
  }

  /**
   * Applies color styling based on log level.
   */
  private static applyColor(
    level: "info" | "error" | "success" | "warning",
    message: string
  ): string {
    switch (level) {
      case "info":
        return chalk.blue(message);
      case "error":
        return chalk.red(message);
      case "success":
        return chalk.green(message);
      case "warning":
        return chalk.yellow(message);
      default:
        return message;
    }
  }
}
