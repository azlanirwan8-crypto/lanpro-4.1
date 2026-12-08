/**
 * Item #200/#201 — manage/Assignee.
 * Item #482 — Reporter hanya Administrator sistem.
 * Item #483 — Hapus: admin sistem full · user ikut checklist.
 * Item #676 — checklist hanya boleh MENCABUT (keputusan pemilik 14 Okt, opsi A).
 */
import { Task } from "../../types";
import { hasPermission } from "../../lib/permissions";
import {
  isUserReporter,
  isUserAssignee,
  canManageIssue,
  canChangeReporter,
  canEditIssue,
  canDeleteIssue,
  IssuePermissionContext,
} from "./issuePermissions";

const buatIssue = (over: Partial<Task> = {}): Task =>
  ({
    id: "task-1",
    reporterId: "user-reporter",
    assigneeId: "user-assignee",
    ...over,
  }) as Task;

const hasPermissionSelaluTrue = (..._args: any[]) => true;
const hasPermissionSelaluFalse = (..._args: any[]) => false;

function ctx(userId: string, userRole: string, systemRole?: string): IssuePermissionContext {
  const roleSistem = systemRole ?? userRole;
  return {
    userRole,
    currentUserProfile: { uid: userId, id: userId, role: roleSistem } as any,
    user: { uid: userId, id: userId, role: roleSistem },
    hasPermission: hasPermissionSelaluTrue,
  };
}

describe("issuePermissions", () => {
  describe("isUserReporter / isUserAssignee", () => {
    it("mengenali reporter dan assignee lewat id", () => {
      const issue = buatIssue();
      expect(isUserReporter(issue, ctx("user-reporter", "user"))).toBe(true);
      expect(isUserAssignee(issue, ctx("user-assignee", "user"))).toBe(true);
      expect(isUserReporter(issue, ctx("orang-lain", "user"))).toBe(false);
      expect(isUserAssignee(issue, ctx("orang-lain", "user"))).toBe(false);
    });

    it("mengenali reporter dan assignee lewat username atau email lama", () => {
      const issue = buatIssue({ reporterId: "reporter@example.test", assigneeId: "assignee-name" });
      const reporter = ctx("reporter-id", "user");
      reporter.currentUserProfile = {
        ...reporter.currentUserProfile!,
        email: "reporter@example.test",
      } as any;
      const assignee = ctx("assignee-id", "user");
      assignee.currentUserProfile = {
        ...assignee.currentUserProfile!,
        username: "assignee-name",
      } as any;

      expect(isUserReporter(issue, reporter)).toBe(true);
      expect(isUserAssignee(issue, assignee)).toBe(true);
    });

    it("mengenali assignee lewat assigneeEmail lama", () => {
      const issue = buatIssue({
        assigneeId: undefined,
        assigneeEmail: "legacy@example.test",
      });
      const assignee = ctx("legacy-id", "user");
      assignee.currentUserProfile = {
        ...assignee.currentUserProfile!,
        email: "legacy@example.test",
      } as any;

      expect(isUserAssignee(issue, assignee)).toBe(true);
      expect(canEditIssue(issue, assignee)).toBe(true);
    });
  });

  describe("canManageIssue (gerbang Delete + Assignee)", () => {
    it("admin selalu bisa manage, walau bukan reporter/assignee", () => {
      expect(canManageIssue(buatIssue(), ctx("orang-lain", "admin"))).toBe(true);
    });

    it("owner, manager, dan head tidak bisa manage task orang lain", () => {
      expect(canManageIssue(buatIssue(), ctx("orang-lain", "owner"))).toBe(false);
      expect(canManageIssue(buatIssue(), ctx("orang-lain", "manager"))).toBe(false);
      expect(canManageIssue(buatIssue(), ctx("orang-lain", "head"))).toBe(false);
    });

    it("reporter bisa manage issue-nya sendiri", () => {
      expect(canManageIssue(buatIssue(), ctx("user-reporter", "user"))).toBe(true);
    });

    it("assignee (BUKAN reporter) TIDAK bisa manage", () => {
      expect(canManageIssue(buatIssue(), ctx("user-assignee", "user"))).toBe(false);
    });

    it("user tak terkait TIDAK bisa manage", () => {
      expect(canManageIssue(buatIssue(), ctx("orang-lain", "user"))).toBe(false);
    });
  });

  describe("canChangeReporter (#482 — hanya Administrator sistem)", () => {
    it("system admin bisa ganti reporter", () => {
      expect(canChangeReporter(buatIssue(), ctx("orang-lain", "user", "admin"))).toBe(true);
    });

    it("project admin (effectiveRole admin, Users.role user) TIDAK bisa", () => {
      expect(canChangeReporter(buatIssue(), ctx("orang-lain", "admin", "user"))).toBe(false);
    });

    it("manager / head / reporter / assignee TIDAK bisa", () => {
      expect(canChangeReporter(buatIssue(), ctx("orang-lain", "manager", "manager"))).toBe(false);
      expect(canChangeReporter(buatIssue(), ctx("orang-lain", "head", "head"))).toBe(false);
      expect(canChangeReporter(buatIssue(), ctx("user-reporter", "user", "user"))).toBe(false);
      expect(canChangeReporter(buatIssue(), ctx("user-assignee", "user", "user"))).toBe(false);
    });

    it("issue null → false", () => {
      expect(canChangeReporter(null, ctx("x", "admin", "admin"))).toBe(false);
    });
  });

  describe("canEditIssue (gerbang field umum: Status, Priority, dst.)", () => {
    it("admin sistem dan reporter tetap bisa edit; role proyek lain dibatasi", () => {
      expect(canEditIssue(buatIssue(), ctx("orang-lain", "admin"))).toBe(true);
      expect(canEditIssue(buatIssue(), ctx("orang-lain", "owner"))).toBe(false);
      expect(canEditIssue(buatIssue(), ctx("orang-lain", "manager"))).toBe(false);
      expect(canEditIssue(buatIssue(), ctx("orang-lain", "head"))).toBe(false);
      expect(canEditIssue(buatIssue(), ctx("user-reporter", "user"))).toBe(true);
    });

    it("assignee (BUKAN reporter) BISA edit task yang diberikan", () => {
      expect(canEditIssue(buatIssue(), ctx("user-assignee", "user"))).toBe(true);
    });

    it("user tak terkait TIDAK bisa edit walau hasPermission selalu true", () => {
      const c = ctx("orang-lain", "user");
      c.hasPermission = hasPermissionSelaluTrue;
      expect(canEditIssue(buatIssue(), c)).toBe(false);
    });
  });

  describe("canDeleteIssue (#483 — admin full · user checklist)", () => {
    it("system admin selalu bisa delete (abaikan checklist)", () => {
      const c = ctx("orang-lain", "user", "admin");
      c.hasPermission = hasPermissionSelaluFalse;
      expect(canDeleteIssue(buatIssue(), c)).toBe(true);
    });

    it("project admin (Users.role user) TIDAK bisa bila checklist menolak", () => {
      const c = ctx("orang-lain", "admin", "user");
      c.hasPermission = hasPermissionSelaluFalse;
      expect(canDeleteIssue(buatIssue(), c)).toBe(false);
    });

    it("reporter boleh delete bila checklist list.delete mengizinkan", () => {
      const c = ctx("user-reporter", "user", "user");
      c.hasPermission = hasPermissionSelaluTrue;
      expect(canDeleteIssue(buatIssue(), c)).toBe(true);
    });

    it("reporter TIDAK otomatis boleh bila checklist menolak", () => {
      const c = ctx("user-reporter", "user", "user");
      c.hasPermission = hasPermissionSelaluFalse;
      expect(canDeleteIssue(buatIssue(), c)).toBe(false);
    });

    it("user lain tidak bisa delete walau checklist mengizinkan", () => {
      const c = ctx("orang-lain", "user", "user");
      c.hasPermission = hasPermissionSelaluTrue;
      expect(canDeleteIssue(buatIssue(), c)).toBe(false);
    });

    it("assignee boleh delete bila checklist mengizinkan", () => {
      const c = ctx("user-assignee", "user", "user");
      c.hasPermission = hasPermissionSelaluTrue;
      expect(canDeleteIssue(buatIssue(), c)).toBe(true);
    });

    it("memanggil hasPermission dengan peran SISTEM + permissions profil", () => {
      const calls: any[] = [];
      const c = ctx("user-reporter", "admin", "user");
      c.currentUserProfile = {
        ...c.currentUserProfile!,
        permissions: { list: { delete: true } },
      } as any;
      c.hasPermission = (...args: any[]) => {
        calls.push(args);
        return true;
      };
      expect(canDeleteIssue(buatIssue(), c)).toBe(true);
      expect(calls[0][0]).toBe("user");
      expect(calls[0][1]).toBe("list");
      expect(calls[0][2]).toBe("delete");
      // #676 opsi A — kepemilikan sudah dipastikan di baris sebelumnya
      // (reporter/assignee), jadi yang dikirim `true`; bit hasil plafon yang
      // memutuskan. Mengirim `false` membuat permissions.ts menolak tanpa
      // membaca checklist, sehingga pencabutan tidak pernah berlaku.
      expect(calls[0][3]).toBe(true);
      expect(calls[0][4]).toEqual(expect.objectContaining({ list: expect.anything() }));
    });
  });

  describe("canDeleteIssue dengan hasPermission SUNGGUHAN (#676 opsi A)", () => {
    const ctxAsli = (userId: string, permissions?: any): IssuePermissionContext => {
      const c = ctx(userId, "user", "user");
      c.hasPermission = hasPermission as any;
      if (permissions) {
        c.currentUserProfile = { ...c.currentUserProfile!, permissions } as any;
        c.user = { ...c.user!, permissions };
      }
      return c;
    };

    it("reporter boleh delete tanpa checklist apa pun (bawaan peran memberi)", () => {
      expect(canDeleteIssue(buatIssue(), ctxAsli("user-reporter"))).toBe(true);
    });

    it("assignee boleh delete tanpa checklist apa pun", () => {
      expect(canDeleteIssue(buatIssue(), ctxAsli("user-assignee"))).toBe(true);
    });

    it("checklist berubah fungsi jadi PENCABUT", () => {
      expect(
        canDeleteIssue(buatIssue(), ctxAsli("user-reporter", { list: { delete: false } }))
      ).toBe(false);
    });

    it("user tak terkait tetap ditolak walau checklist memberi", () => {
      expect(canDeleteIssue(buatIssue(), ctxAsli("orang-lain", { list: { delete: true } }))).toBe(
        false
      );
    });

    it("viewer tidak bisa diberi hak delete lewat checklist", () => {
      const c = ctx("user-reporter", "viewer", "viewer");
      c.hasPermission = hasPermission as any;
      c.currentUserProfile = {
        ...c.currentUserProfile!,
        permissions: { list: { delete: true } },
      } as any;
      expect(canDeleteIssue(buatIssue(), c)).toBe(false);
    });
  });
});
