import api from "@/lib/api";

export interface CreateExecutionPayload {
  entryPath: string;
}

export interface ExecutionInputPayload {
  data: string;
}

export const executionService = {
  async start(workspaceId: string, payload: CreateExecutionPayload) {
    const { data } = await api.post(
      `/workspaces/${workspaceId}/executions`,
      payload,
    );

    if (!data.success) {
      throw new Error(data.message ?? "Failed to start execution.");
    }

    return data.data;
  },

  async get(workspaceId: string, executionId: string) {
    const { data } = await api.get(
      `/workspaces/${workspaceId}/executions/${executionId}`,
    );

    if (!data.success) {
      throw new Error(data.message ?? "Failed to fetch execution.");
    }

    return data.data;
  },

  async cancel(workspaceId: string, executionId: string) {
    const { data } = await api.post(
      `/workspaces/${workspaceId}/executions/${executionId}/cancel`,
    );

    if (!data.success) {
      throw new Error(data.message ?? "Cancellation failed.");
    }

    return data.data;
  },

  async sendInput(
    workspaceId: string,
    executionId: string,
    payload: ExecutionInputPayload,
  ) {
    const { data } = await api.post(
      `/workspaces/${workspaceId}/executions/${executionId}/input`,
      payload,
    );

    if (!data.success) {
      throw new Error(data.message ?? "Failed to send input.");
    }

    return data.data;
  },
};
