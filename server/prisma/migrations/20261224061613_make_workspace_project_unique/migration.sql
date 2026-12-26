/*
  Warnings:

  - A unique constraint covering the columns `[projectId]` on the table `workspaces` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "workspaces_projectId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_projectId_key" ON "workspaces"("projectId");
