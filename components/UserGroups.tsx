import type { PermGroup } from "@/lib/perms";

/** Ô tích nhóm quyền trong biểu mẫu nhân viên. Ẩn khi chưa có nhóm nào hoặc chưa chạy SQL 012. */
export default function UserGroups({ groups, userId }: { groups: PermGroup[] | null; userId?: string }) {
  const L = (groups ?? []).filter((g) => !g.role);
  if (!L.length) return null;
  return (
    <div className="lbl" role="group" aria-label="Nhóm quyền">
      Nhóm quyền (cộng thêm vào quyền của chức vụ)
      <input type="hidden" name="had_groups" value="1" />
      <div className="daychk">
        {L.map((g) => (
          <label key={g.id}>
            <input type="checkbox" name="perm_groups" value={g.id} defaultChecked={!!userId && g.member_ids.includes(userId)} />
            {g.name}
          </label>
        ))}
      </div>
    </div>
  );
}
