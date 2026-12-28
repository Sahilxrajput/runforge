import type { Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../../lib/auth.js";
import WorkspaceService from "./workspace.service.js";

type WorkspaceRequest = Request<{ workspaceId: string }>;

class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  private async getUserId(req: Request): Promise<string | null> {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    return session?.user?.id ?? null;
  }

  private handleError(res: Response, error: unknown) {
    console.error("[WorkspaceController]", error);

    const message =
      error instanceof Error ? error.message : "Internal server error";

    let status = 500;

    if (
      message === "Execution not found." ||
      message === "Workspace not found." ||
      message === "Project not found."
    ) {
      status = 404;
    } else if (message.includes("not supported")) {
      status = 400;
    }

    return res.status(status).json({
      success: false,
      message: status === 500 ? "Internal server error" : message,
    });
  }

  getUserWorkspaces = async (req: Request, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const workspaces = await this.workspaceService.getUserWorkspaces(userId);

      return res.status(200).json({
        success: true,
        data: workspaces,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  createWorkspace = async (req: Request, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const { projectId } = req.body as {
        projectId?: string;
      };

      if (!projectId || typeof projectId !== "string") {
        return res.status(400).json({
          success: false,
          message: "A valid projectId is required.",
        });
      }

      const workspace = await this.workspaceService.createWorkspace({
        projectId,
        userId,
      });

      return res.status(201).json({
        success: true,
        message: "Workspace created successfully.",
        data: workspace,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  getWorkspace = async (req: WorkspaceRequest, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const workspace = await this.workspaceService.getWorkspace(
        req.params.workspaceId,
        userId,
      );

      return res.status(200).json({
        success: true,
        data: workspace,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  getWorkspaceStatus = async (req: WorkspaceRequest, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const status = await this.workspaceService.getWorkspaceStatus(
        req.params.workspaceId,
        userId,
      );

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  startWorkspace = async (req: WorkspaceRequest, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const workspace = await this.workspaceService.startWorkspace(
        req.params.workspaceId,
        userId,
      );

      return res.status(200).json({
        success: true,
        message: "Workspace started successfully.",
        data: workspace,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  stopWorkspace = async (req: WorkspaceRequest, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const workspace = await this.workspaceService.stopWorkspace(
        req.params.workspaceId,
        userId,
      );

      return res.status(200).json({
        success: true,
        message: "Workspace stopped successfully.",
        data: workspace,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  deleteWorkspace = async (req: WorkspaceRequest, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      await this.workspaceService.deleteWorkspace(
        req.params.workspaceId,
        userId,
      );

      return res.status(200).json({
        success: true,
        message: "Workspace deleted successfully.",
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };

  replaceWorkspace = async (req: WorkspaceRequest, res: Response) => {
    try {
      const userId = await this.getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const workspaceId = req.params.workspaceId;

      if (!workspaceId || typeof workspaceId !== "string") {
        return res.status(400).json({
          success: false,
          message: "A valid workspaceId is required.",
        });
      }

      console.log("[WorkspaceController] Replacing workspace:", {
        workspaceId,
        userId,
      });

      const workspace = await this.workspaceService.replaceWorkspace(
        workspaceId,
        userId,
      );

      return res.status(200).json({
        success: true,
        message: "Workspace container replaced successfully.",
        data: workspace,
      });
    } catch (error) {
      return this.handleError(res, error);
    }
  };
}

export default WorkspaceController;
