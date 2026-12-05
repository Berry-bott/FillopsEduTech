import { useEffect } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import useNewsStore from "@/store/adminNewsStore";
import Logo from "@/assets/images/fillopsLogo.png";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const AUDIENCE_LABEL = { ALL: "General", USERS_ONLY: "Students", TUTORS_ONLY: "Tutors" };
const AUDIENCE_COLOR = {
  ALL:         "bg-indigo-100 text-indigo-700",
  USERS_ONLY:  "bg-emerald-100 text-emerald-700",
  TUTORS_ONLY: "bg-amber-100 text-amber-700",
};

function decodeHtmlEntities(html) {
  if (!html) return "";
  const textarea = document.createElement("textarea");
  textarea.innerHTML = String(html);
  return textarea.value;
}

function cleanNewsContent(html) {
  if (!html) return "";
  let cleaned = decodeHtmlEntities(html)
    .replace(/<o:p[^>]*>[\s\S]*?<\/o:p>/gi, "")
    .replace(/<o:p[^>]*\/>/gi, "")
    .replace(/&lt;o:p[^&]*&gt;[\s\S]*?&lt;\/o:p&gt;/gi, "")
    .replace(/&lt;o:p[^&]*\/&gt;/gi, "")
    .replace(/(&amp;)+nbsp;/gi, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ")
    .replace(/[^\S\r\n]{2,}/g, " ")
    .replace(/line-height\s*:\s*[^;"]+;?/gi, "")
    .replace(/margin(?:-top|-bottom)?\s*:\s*[^;"]+;?/gi, "")
    .replace(/mso-[^;"]+;?/gi, "")
    .replace(/\s*style="\s*"/gi, "")
    .replace(/<(p|div)([^>]*)>\s*<br\s*\/?>(?!\s*<\/\1>)/gi, "<$1$2>")
    .replace(/([^>\s])\s*<br\s*\/?>\s*<\/(p|div)>/gi, "$1</$2>")
    .replace(
      /(?:<(?:p|div)[^>]*>\s*(?:<br\s*\/?>|&nbsp;|<b>\s*<\/b>|<strong>\s*<\/strong>|<i>\s*<\/i>|<em>\s*<\/em>|<span>\s*<\/span>|\s*)*<\/(?:p|div)>\s*)+/gi,
      '<span class="block -mt-[10px] h-[30px]" aria-hidden="true"></span>'
    )
    .replace(/(?:<br\s*\/?>\s*){2,}/gi, '<span class="block h-[30px]" aria-hidden="true"></span>')
    .replace(/^(?:\s*(?:<span class="block (?:-mt-\[10px\] )?h-\[30px\]" aria-hidden="true"><\/span>|<br\s*\/?>)\s*)+/gi, "")
    .replace(/(?:\s*(?:<span class="block (?:-mt-\[10px\] )?h-\[30px\]" aria-hidden="true"><\/span>|<br\s*\/?>)\s*)+$/gi, "");
  return cleaned.trim();
}

function stripHtml(html) {
  return (decodeHtmlEntities(html) || "")
    .replace(/&amp;nbsp;/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function fmtDate(d) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}
function readTime(html) {
  return Math.max(1, Math.ceil(stripHtml(html).trim().split(/\s+/).filter(Boolean).length / 200));
}

// ─── Navbar ───────────────────────────────────────────────────────────────────
function Navbar() {
  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
        <Link to="/news" className="flex items-center gap-2.5 no-underline">
         <div>
          <img src={Logo} alt="FillOps Logo" className="w-8 h-8 object-contain" />
         </div>
          <span className="text-[15px] font-bold text-slate-900 tracking-tight">FillOps News</span>
        </Link>
        <div className="hidden md:flex items-center gap-4 text-[13px] text-slate-500">
          <Link to="/news" className="hover:text-slate-900 no-underline transition-colors font-medium">All Stories</Link>
        </div>
      </div>
    </nav>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer className="bg-white border-t border-slate-100 mt-20">
      <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
            </svg>
          </div>
          <span className="font-bold text-slate-800">FillOps News</span>
        </div>
        <p className="text-xs text-slate-400">© {new Date().getFullYear()} FillOps. All rights reserved.</p>
      </div>
    </footer>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function NewsDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { selectedNews, isLoading, error, fetchNewsById, clearError } = useNewsStore();

  // Where to go when the user clicks "back" — admin preview sets state.from
  const backPath  = location.state?.from ?? "/news/admin";
  const backLabel = "Back to stories";

  useEffect(() => {
    clearError();
    fetchNewsById(id);
    window.scrollTo(0, 0);
  }, [id]);

  // ── Loading ──
  if (isLoading) return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <div className="flex flex-col items-center justify-center py-40 gap-4">
        <div className="w-10 h-10 rounded-full border-4 border-slate-100 border-t-indigo-600 animate-spin" />
        <p className="text-sm text-slate-400 font-medium">Loading story…</p>
      </div>
      <Footer />
    </div>
  );

  // ── Error ──
  if (error) return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <div className="flex flex-col items-center justify-center py-40 gap-4">
        <span className="text-5xl">⚠️</span>
        <h3 className="text-lg font-semibold text-slate-700" style={{ fontFamily: "Georgia, serif" }}>Story not found</h3>
        <p className="text-sm text-red-400 text-center max-w-xs">{error}</p>
        <button onClick={() => navigate(backPath)}
          className="mt-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors">
          ← {backLabel}
        </button>
      </div>
      <Footer />
    </div>
  );

  if (!selectedNews) return null;

  const author     = selectedNews.author;
  const authorName = author ? `${author.firstName} ${author.lastName}` : "FillOps";
  const authorInit = author ? `${author.firstName?.[0] ?? ""}${author.lastName?.[0] ?? ""}` : "F";
  const date       = fmtDate(selectedNews.publishedAt || selectedNews.createdAt);
  const decodedContent = decodeHtmlEntities(selectedNews.content || "");
  const rt         = readTime(decodedContent);
  const isHtml     = /<[a-z][\s\S]*>/i.test(decodedContent);
  const plainText  = stripHtml(decodedContent);
  const excerpt    = plainText.slice(0, 180);

  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      <Navbar />

      <main className="max-w-3xl mx-auto px-6 py-10">

        {/* Back link */}
        <button onClick={() => navigate(backPath)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-8 transition-colors group bg-transparent border-0 cursor-pointer p-0">
          <svg style={{ width: 14, height: 14 }} className="group-hover:-translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          {backLabel}
        </button>

        {/* Audience pill */}
        <div className="mb-4">
          <span className={`inline-block text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full ${AUDIENCE_COLOR[selectedNews.targetAudience] ?? AUDIENCE_COLOR.ALL}`}>
            {AUDIENCE_LABEL[selectedNews.targetAudience] ?? "General"}
          </span>
        </div>

        {/* Title */}
        <h1 className="font-bold text-slate-900 leading-tight mb-4"
          style={{ fontFamily: "Georgia, serif", fontSize: "clamp(1.75rem, 4vw, 2.5rem)", lineHeight: 1.18 }}>
          {selectedNews.title}
        </h1>

        {/* Author row */}
        <div className="flex items-center justify-between py-4 border-y mb-8" style={{ borderColor: "#e8eaed" }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center text-white text-sm font-bold shrink-0 shadow-sm">
              {authorInit}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 leading-none mb-1">{authorName}</p>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{date}</span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <svg style={{ width: 12, height: 12 }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {rt} min read
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={() => navigator.share?.({ title: selectedNews.title, url: window.location.href }).catch(() => {})}
            className="p-2 rounded-full border border-slate-200 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-colors">
            <svg style={{ width: 16, height: 16 }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
            </svg>
          </button>
        </div>

        {/* Cover image */}
        {selectedNews.coverImage && (
          <div className="mb-8 rounded-2xl overflow-hidden bg-slate-100" style={{ maxHeight: 460 }}>
            <img src={selectedNews.coverImage} alt={selectedNews.title}
              className="w-full h-full object-cover"
              onError={e => { e.target.parentElement.style.display = "none"; }} loading="lazy" />
            <p className="text-[11px] text-slate-400 mt-2 px-1 text-center italic">
              — FillOps News Photography
            </p>
          </div>
        )}

        {/* Article body */}
        {isHtml ? (
          <div
            className="
              break-words
              [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:!mt-5 [&_h2]:!mb-2 [&_h2]:!leading-snug
              [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-slate-800 [&_h3]:!mt-4 [&_h3]:!mb-1.5 [&_h3]:!leading-snug
              [&_p]:text-[1.05rem] [&_p]:!leading-[1.1] [&_p]:text-slate-700 [&_p]:!mb-[10px]
              [&>div]:text-[1.05rem] [&>div]:!leading-[1.1] [&>div]:text-slate-700 [&>div]:!mb-[10px]
              [&_a]:text-indigo-600 [&_a]:underline [&_a]:underline-offset-2 [&_a]:hover:text-indigo-700
              [&_strong]:text-slate-900 [&_strong]:font-bold
              [&_em]:italic [&_em]:text-slate-600
              [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:!mb-[10px] [&_ul]:space-y-0.5
              [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:!mb-[10px] [&_ol]:space-y-0.5
              [&_li]:text-slate-700 [&_li]:text-[1.05rem] [&_li]:!leading-[1.1]
              [&_blockquote]:border-l-4 [&_blockquote]:border-indigo-400 [&_blockquote]:pl-5 [&_blockquote]:italic [&_blockquote]:text-slate-500 [&_blockquote]:my-3
              [&_hr]:border-slate-200 [&_hr]:my-5
            "
            dangerouslySetInnerHTML={{ __html: cleanNewsContent(selectedNews.content) }}
          />
        ) : (
          <div className="space-y-[10px]">
            {(selectedNews.content || "").split("\n").filter(p => p.trim()).map((para, i) => (
              <p key={i} className="text-slate-700 !leading-[1.1] break-words"
                style={{ fontSize: "1.05rem", fontFamily: "Georgia, serif" }}>
                {para.replace(/\s+/g, " ").trim()}
              </p>
            ))}
          </div>
        )}

        {/* Bottom back */}
        <div className="mt-14 pt-8 border-t border-slate-100">
          <button onClick={() => navigate(backPath)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition-colors bg-transparent border-0 cursor-pointer p-0">
            <svg style={{ width: 16, height: 16 }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            {backLabel}
          </button>
        </div>
      </main>

      <Footer />
    </div>
  );
}