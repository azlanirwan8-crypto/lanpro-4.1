import { Task, Sprint, UserProfile, MasterData } from "../../types";
import type { IssuePermissionContext } from "../issues/issuePermissions";

export interface PlanningViewProps {
  tasks: Task[];
  sprints: Sprint[];
  masterData: MasterData[];
  userRole: string;
  currentUserProfile: UserProfile | null;
  /**
   * #688 — `currentUserProfile` termuat belakangan; identitas untuk saring
   * "My Tasks" butuh cadangan. Modul lain sudah menerima `user` dari AppRoutes.
   */
  user?: UserProfile | null;
  projectMembers: UserProfile[];
  hasPermission?: IssuePermissionContext["hasPermission"];
  updateTaskField?: (taskId: string, field: "status", value: string) => Promise<unknown>;
  isUpdatingTask?: Record<string, boolean>;
  expandedSprintId: string | null;
  setExpandedSprintId: (id: string | null) => void;
  setSelectedTaskForDetail: (task: Task) => void;
  setIsTaskDetailModalOpen: (isOpen: boolean) => void;
  setIsNewSprintModalOpen: (isOpen: boolean) => void;
  setIsEditSprintModalOpen: (isOpen: boolean) => void;
  setEditingSprint: (sprint: Sprint) => void;
  handleStartSprint: (sprintId: string) => void;
  handleCompleteSprint: (sprintId: string) => void;
  handleDeleteSprint: (sprintId: string) => void;
  handleDragEndPlanning: (result: any) => void;
}
