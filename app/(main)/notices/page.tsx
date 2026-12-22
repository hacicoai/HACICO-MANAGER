import NoticeBoard from "@/components/NoticeBoard";
import { getLookups, getMe } from "@/lib/data";
import { loadNotices } from "@/lib/notices-data";

export default async function Notices({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [{ me, can }, lk, data, sp] = await Promise.all([getMe(), getLookups(), loadNotices(), searchParams]);
  if (!data) {
    return (
      <>
        <div className="head"><h1>Bảng thông báo</h1></div>
        <div className="panel">
          <p className="msg err">
            Bảng thông báo chưa bật. Giám đốc mở Supabase → SQL Editor, dán nội dung file <b>011_bang_thong_bao.sql</b> rồi bấm Run.
          </p>
        </div>
      </>
    );
  }
  const lead = can("notice.post");
  return (
    <NoticeBoard
      initial={data}
      openId={sp.id}
      canPost={lead}
      me={{ id: me.id, role: me.role }}
      departments={lead ? lk.departments : []}
      people={lead ? lk.people.filter((p) => p.active) : []}
    />
  );
}
