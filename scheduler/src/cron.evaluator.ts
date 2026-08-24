import cronParser from "cron-parser";

export class CronEvaluator {
  /**
   * Calculates the next execution Date for a given cron expression and timezone.
   * Returns null if cron expression is invalid.
   */
  static getNextRunDate(
    cronExpression: string,
    timezone: string = "UTC",
    currentDate: Date = new Date()
  ): Date | null {
    try {
      const interval = cronParser.parseExpression(cronExpression, {
        currentDate,
        tz: timezone,
      });

      return interval.next().toDate();
    } catch (error: any) {
      console.error(
        `[CronEvaluator] Invalid cron expression "${cronExpression}" (TZ: ${timezone}):`,
        error.message
      );
      return null;
    }
  }

  /**
   * Validates whether a cron expression string is syntactically valid.
   */
  static isValidCron(cronExpression: string): boolean {
    try {
      cronParser.parseExpression(cronExpression);
      return true;
    } catch {
      return false;
    }
  }
}
