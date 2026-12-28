import type { Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../../lib/auth.js";
import ExecutionService from "./execution.service.js";

type WorkspaceRequest = Request<{ workspaceId: string }>;

class ExecutionController {
  constructor(private readonly executionService: ExecutionService) {}

  private async getUserId(req: Request): Promise<string | null> {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    return session?.user?.id ?? null;
  }

  private handleError(res: Response, error: unknown) {
    const message =
      error instanceof Error ? error.message : "Internal server error";

    console.error("[ExecutionController]", error);

    const notFound =
      message.includes("not found") || message.includes("not running");

    const badRequest =
      message.includes("Invalid") ||
      message.includes("Only Node.js") ||
      message.includes("not supported") ||
      message.includes("too large");

    return res.status(notFound ? 404 : badRequest ? 400 : 500).json({
      success: false,
      message: notFound || badRequest ? message : "Internal server error",
    });
  }

  startExecution = async (req: WorkspaceRequest, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const { entryPath } = req.body as {
        entryPath?: string;
      };

      if (typeof entryPath !== "string") {
        return res.status(400).json({
          success: false,
          message: "A valid entryPath is required.",
        });
      }

      const execution = await this.executionService.startExecution({
        workspaceId: req.params.workspaceId,
        userId,
        entryPath,
      });

      return res.status(201).json({
        success: true,
        message: "Execution started.",
        data: execution,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  cancelExecution = async (
    req: Request<{ workspaceId: string; executionId: string }>,
    res: Response,
  ) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const execution = await this.executionService.cancelExecution(
        req.params.workspaceId,
        req.params.executionId,
        userId,
      );

      return res.status(200).json({
        success: true,
        message: "Execution cancelled.",
        data: execution,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  getExecution = async (
    req: Request<{
      workspaceId: string;
      executionId: string;
    }>,
    res: Response,
  ) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const execution = await this.executionService.getExecution(
        req.params.workspaceId,
        req.params.executionId,
        userId,
      );

      return res.status(200).json({
        success: true,
        data: execution,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  sendInput = async (
    req: Request<{
      workspaceId: string;
      executionId: string;
    }>,
    res: Response,
  ) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const { data } = req.body as {
        data?: string;
      };

      if (typeof data !== "string" || data.length === 0) {
        return res.status(400).json({
          success: false,
          message: "A valid input string is required.",
        });
      }

      const result = await this.executionService.sendInput(
        req.params.workspaceId,
        req.params.executionId,
        userId,
        data,
      );

      return res.status(200).json({
        success: true,
        message: "Input sent.",
        data: result,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };
}

export default ExecutionController;
