

import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import useBlogStore from "@/store/adminBlogStore";
import { CATEGORY_BADGE, CATEGORY_DOT } from "../../../components/DashboardComponents/admin/blog/admin/BlogUtils";
import Logo from "@/assets/images/fillopsLogo.png";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function stripHtml(html) {
  return (html || "")
    .replace(/<o:p[^>]*>[\s\S]*?<\/o:p>/gi, "")
    .replace(/<o:p[^>]*\/>/gi, "")
    .replace(/&lt;o:p[^&]*&gt;[\s\S]*?&lt;\/o:p&gt;/gi, "")
    .replace(/&lt;o:p[^&]*\/&gt;/gi, "")
    .replace(/&lt;[^&>]+&gt;/gi, " ")
    .replace(/(&amp;)+nbsp;/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\u00a0/g, " ")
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
  return new Date(d).toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric",
  });
}

function readTime(html) {
  return Math.max(1, Math.ceil(stripHtml(html).trim().split(/\s+/).filter(Boolean).length / 200));
}

function cleanExcerpt(html, max = 120) {
  const IMAGE_URL_RE = /https?:\/\/[^\s<>"']+\.(?:jpg|jpeg|png|gif|webp|svg|bmp|tiff?|avif)/gi;
  const stripped = stripHtml(html).replace(IMAGE_URL_RE, "").replace(/\s+/g, " ").trim();
  if (!stripped) return "";
  return stripped.length > max ? stripped.slice(0, max).trim() + "..." : stripped;
}

function decodeHtmlEntities(html) {
  if (!html) return "";

  const textarea = document.createElement("textarea");
  textarea.innerHTML = String(html);
  return textarea.value;
}

function convertBareImageUrls(html) {
  if (!html) return html;
  const IMAGE_URL_RE =
    /(?<!['"=])(https?:\/\/[^\s<>"']+\.(?:jpg|jpeg|png|gif|webp|svg|bmp|tiff?|avif))(?![^<]*>)/gi;

  return html.replace(IMAGE_URL_RE, (url) => {
    return (
      `<figure style="margin:2rem 0;">` +
      `<img src="${url}" alt="" class="content-img" style="border-radius:12px;display:block;" />` +
      `</figure>`
    );
  });
}

function cleanBlogContent(html) {
  if (!html) return "";

  // 1. Decode HTML entities
  let cleaned = decodeHtmlEntities(html);

  // 2. Remove Microsoft Office / Word XML artifacts
  cleaned = cleaned
    .replace(/<o:p[^>]*>[\s\S]*?<\/o:p>/gi, "")
    .replace(/<o:p[^>]*\/>/gi, "")
    .replace(/&lt;o:p[^&]*&gt;[\s\S]*?&lt;\/o:p&gt;/gi, "")
    .replace(/&lt;o:p[^&]*\/&gt;/gi, "");

  // 3. Normalize non-breaking spaces
  cleaned = cleaned
    .replace(/(&amp;)+nbsp;/gi, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ");

  // 4. Collapse 2 or more horizontal spaces into a single space (collapses tab-like indentations)
  cleaned = cleaned.replace(/[^\S\r\n]{2,}/g, " ");

  // 5. Clean excessive line-height and margins from inline styles (pasted from Word/Docs)
  cleaned = cleaned
    .replace(/line-height\s*:\s*[^;"]+;?/gi, "")
    .replace(/margin(?:-top|-bottom)?\s*:\s*[^;"]+;?/gi, "")
    .replace(/mso-[^;"]+;?/gi, "")
    .replace(/\s*style="\s*"/gi, "");

  // 6. Clean leading/trailing <br> within paragraphs/divs while preserving standalone empty lines
  cleaned = cleaned
    .replace(/<(p|div)([^>]*)>\s*<br\s*\/?>(?!\s*<\/\1>)/gi, "<$1$2>")
    .replace(/([^>\s])\s*<br\s*\/?>\s*<\/(p|div)>/gi, "$1</$2>");

  // 7. Collapse consecutive empty paragraphs/divs into a 30px double-Enter spacer (overlaps 10px margin)
  //    and reduce 2+ <br> breaks to 30px
  cleaned = cleaned
    .replace(
      /(?:<(?:p|div)[^>]*>\s*(?:<br\s*\/?>|&nbsp;|<b>\s*<\/b>|<strong>\s*<\/strong>|<i>\s*<\/i>|<em>\s*<\/em>|<span>\s*<\/span>|\s*)*<\/(?:p|div)>\s*)+/gi,
      '<span class="block -mt-[10px] h-[30px]" aria-hidden="true"></span>'
    )
    .replace(/(?:<br\s*\/?>\s*){2,}/gi, '<span class="block h-[30px]" aria-hidden="true"></span>');

  // 8. Remove leading and trailing empty blocks/spacers at the start/end of content
  cleaned = cleaned
    .replace(/^(?:\s*(?:<span class="block (?:-mt-\[10px\] )?h-\[30px\]" aria-hidden="true"><\/span>|<br\s*\/?>)\s*)+/gi, "")
    .replace(/(?:\s*(?:<span class="block (?:-mt-\[10px\] )?h-\[30px\]" aria-hidden="true"><\/span>|<br\s*\/?>)\s*)+$/gi, "");

  // 9. Convert bare image URLs to responsive figure blocks
  cleaned = convertBareImageUrls(cleaned);

  return cleaned.trim();
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer className="bg-white border-t border-slate-100 mt-20">
      <div className="max-w-8xl mx-auto px-6 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 no-underline">
           <span className="text-primary dark:text-primary text-xl md:text-[1rem] xmd:text-2xl lg:text-3xl font-extrabold">Fillop<span className="text-orange-500">Blog</span></span>
        </Link>
        <div className="hidden md:flex items-center gap-4 text-[13px] text-slate-500">
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} Fillop. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}

// ─── Category Pill ────────────────────────────────────────────────────────────
function CategoryPill({ category }) {
  if (!category) return null;
  const badge = CATEGORY_BADGE[category] ?? "bg-slate-100 text-slate-700 ring-1 ring-slate-200";
  const dot   = CATEGORY_DOT[category]   ?? "bg-slate-400";
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full ${badge}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {category}
    </span>
  );
}

// ─── Recent Blog Card (matching BlogPage.jsx) ─────────────────────────────────
function RecentBlogCard({ blog }) {
  const author = blog.author ? `${blog.author.firstName} ${blog.author.lastName}` : "FillOps";
  const excerpt = blog.metaDescription || cleanExcerpt(blog.content, 110);
  const title = (blog.title || "").replace(/\s+/g, " ").trim();
  const destination = blog.slug || blog.id;

  return (
    <Link
      to={`/blog/${destination}`}
      state={{ from: "/blog" }}
      className="group block no-underline bg-white rounded-2xl border border-slate-100 shadow-[0_2px_12px_-4px_rgba(0,0,0,0.07)] hover:shadow-[0_8px_32px_-8px_rgba(0,0,0,0.14)] hover:-translate-y-0.5 transition-all duration-300 overflow-hidden h-full flex flex-col"
    >
      {blog.coverImage ? (
        <div className="h-40 shrink-0 overflow-hidden bg-slate-100">
          <img
            src={blog.coverImage}
            alt={title}
            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
            onError={(e) => { e.target.parentElement.style.display = "none"; }}
          />
        </div>
      ) : (
        <div className="h-40 shrink-0 bg-gradient-to-br from-slate-100 to-slate-50 flex items-center justify-center">
          <svg className="w-10 h-10 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>
      )}
      <div className="px-5 py-4 flex flex-col flex-1 justify-between">
        <div>
          {blog.category && (
            <div className="mb-2">
              <CategoryPill category={blog.category} />
            </div>
          )}
          <h3
            className="font-bold text-slate-900 mb-1.5 line-clamp-2 leading-snug group-hover:text-primary transition-colors text-[15px] break-words"
            style={{ fontFamily: "Georgia, serif" }}
          >
            {title}
          </h3>
          {excerpt && (
            <p className="text-[13px] text-slate-500 line-clamp-2 leading-snug mb-2 break-words">
              {excerpt}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-2">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center text-white text-[9px] font-black shrink-0">
              {author[0]}
            </div>
            <span className="text-[11px] text-slate-400 font-medium truncate max-w-[120px]">{author}</span>
            <span className="text-slate-300 text-[10px]">·</span>
            <span className="text-[11px] text-slate-400 whitespace-nowrap">{fmtDate(blog.publishedAt || blog.createdAt)}</span>
          </div>
          <span className="text-[11px] text-slate-400 shrink-0">{readTime(blog.content)} min</span>
        </div>
      </div>
    </Link>
  );
}

// ─── Recent Posts Cards Section ───────────────────────────────────────────────
function RecentPostsLinks({ currentSlug }) {
  const [recentPosts, setRecentPosts] = useState([]);

  useEffect(() => {
    let isMounted = true;
    async function loadRecent() {
      try {
        const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/blog?page=1&limit=12`);
        if (!res.ok) return;
        const data = await res.json();
        const items =
          data?.data?.blogs ??
          data?.blogs ??
          data?.data?.items ??
          data?.items ??
          (Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []);

        if (isMounted) {
          const filtered = (items || [])
            .filter((b) => b.slug !== currentSlug && b.id !== currentSlug)
            .slice(0, 6);
          setRecentPosts(filtered);
        }
      } catch (err) {
        // secondary section failure should not impact main post
      }
    }
    loadRecent();
    return () => { isMounted = false; };
  }, [currentSlug]);

  if (!recentPosts.length) return null;

  return (
    <div className="mt-16 pt-10 border-t border-slate-200">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2
            className="text-xl md:text-2xl font-bold text-red-500 leading-snug"
            style={{ fontFamily: "Georgia, serif" }}
          >
            More News from Fillop News Desk
          </h2>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            Stay updated with the latest educational news, exam announcements, and guides.
          </p>
        </div>
        <Link
          to="/blog"
          className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary-hover transition-colors"
        >
          View all
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {recentPosts.map((post) => (
          <RecentBlogCard key={post.id || post.slug} blog={post} />
        ))}
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function BlogDetailPage() {
  const { slug } = useParams();
  const location  = useLocation();
  const navigate  = useNavigate();
  const backLabel = location.state?.from?.includes("admin") ? "Back to dashboard" : "Back";

  // ✅ useEffect correctly inside the component
  useEffect(() => {
    const style = document.createElement("style");
    style.id = "content-img-style";
    style.innerHTML = `
      .content-img { max-width: 100%; height: auto; }
    `;
    if (!document.getElementById("content-img-style")) {
      document.head.appendChild(style);
    }

    return () => {
      const el = document.getElementById("content-img-style");
      if (el) document.head.removeChild(el);
    };
  }, []);

// ─── Navbar ───────────────────────────────────────────────────────────────────
  function Navbar() {
    return (
  <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
    <div className="max-w-8xl mx-auto px-6 py-8 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 no-underline">
          <img src={Logo} alt="FillOps" className="w-8 h-8 object-contain" />
           <span className="text-primary dark:text-primary text-xl md:text-[1rem] xmd:text-2xl lg:text-3xl font-extrabold">Fillop<span className="text-orange-500">Blog</span></span>
        </Link>
      <div className="flex items-center gap-8 text-[13px] text-slate-500">
        <button
          onClick={() => navigate(backPath)}
          className="flex items-center gap-1.5 bg-gray-200 border text-md font-extrabold text-black 
           transition-colors cursor-pointer py-2 px-8"
        >
          {backLabel}
        </button>
      </div>
    </div>
  </nav>
    );
  }

  const {
    selectedBlog, isLoading, error,
    fetchBlogBySlug, fetchAdminBlogById, clearError,
  } = useBlogStore();

  const backPath  = location.state?.from ?? "/blog";

  useEffect(() => {
    clearError();
    window.scrollTo(0, 0);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);
    if (isUuid) fetchAdminBlogById(slug);
    else        fetchBlogBySlug(slug);
  }, [slug]);


  if (isLoading) return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <div className="flex flex-col items-center justify-center py-40 gap-4">
        <div className="w-10 h-10 rounded-full border-4 border-slate-100 border-t-primary-hover animate-spin" />
        <p className="text-sm text-slate-400 font-medium">Loading post…</p>
      </div>
      <Footer />
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <div className="flex flex-col items-center justify-center py-40 gap-4">
        <span className="text-5xl">⚠️</span>
        <h3 className="text-lg font-semibold text-slate-700" style={{ fontFamily: "Georgia, serif" }}>
          Post not found
        </h3>
        <p className="text-sm text-red-400 text-center max-w-xs">{error}</p>
        <button
          onClick={() => navigate(backPath)}
          className="mt-2 px-5 py-2.5 bg-primary-hover hover:bg-primary text-white text-sm font-semibold rounded-xl transition-colors"
        >
          ← {backLabel}
        </button>
      </div>
      <Footer />
    </div>
  );

  if (!selectedBlog) return null;

  const author     = selectedBlog.author;
  const authorName = author ? `${author.firstName} ${author.lastName}` : "FillOps";
  const authorInit = author
    ? `${author.firstName?.[0] ?? ""}${author.lastName?.[0] ?? ""}`
    : "F";
  const date   = fmtDate(selectedBlog.publishedAt || selectedBlog.createdAt);
  const rt     = readTime(selectedBlog.content);
  const isHtml = /<[a-z][\s\S]*>/i.test(selectedBlog.content || "");

  const renderedContent = cleanBlogContent(selectedBlog.content || "");

  return (
    <div className="min-h-screen bg-white" >
      {(() => {
        document.title = selectedBlog.metaTitle || selectedBlog.title || "FillOps Blog";
        const desc = document.querySelector('meta[name="description"]');
        if (desc && selectedBlog.metaDescription) desc.setAttribute("content", selectedBlog.metaDescription);
        return null;
      })()}

      <Navbar />

        {selectedBlog.coverImage && (
        <div className="max-w-7xl mx-auto px-6 mt-8">
          <img
            src={selectedBlog.coverImage}
            alt={selectedBlog.title}
            className="w-full h-[400px] object-top object-cover rounded-2xl block"
            onError={e => { e.target.parentElement.style.display = "none"; }}
          />
        </div>
      )}
      <main className="max-w-6xl mx-auto px-6 py-10">

        {/* Category */}
        {selectedBlog.category && (
          <div className="mb-4">
            <CategoryPill category={selectedBlog.category} />
          </div>
        )}

        {/* Title */}
        <h1
          className="font-bold text-slate-900 leading-tight mb-4 break-words"
          style={{ fontFamily: "Georgia, serif", fontSize: "clamp(1.75rem, 4vw, 2.5rem)", lineHeight: 1.18 }}
        >
          {selectedBlog.title?.replace(/\s+/g, " ").trim()}
        </h1>

        {/* Subtitle */}
        {selectedBlog.metaDescription && (
          <p className="text-base text-slate-500 leading-normal mb-5 border-l-4 border-primary pl-4 italic break-words">
            {selectedBlog.metaDescription.replace(/\s+/g, " ").trim()}
          </p>
        )}

        {/* Author row */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-4 border-y mb-8 border-slate-200">
  
        {/* LEFT SIDE */}
        <div className="flex items-start sm:items-center gap-3">
          
          {/* Avatar */}
          <div className="w-10 h-10 rounded-full bg-primary-hover flex items-center justify-center text-white text-sm font-bold shrink-0 shadow-sm">
            {authorInit}
          </div>

          {/* Author Info */}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800 leading-tight truncate">
              {authorName}
            </p>

            {/* Meta */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 mt-1">
              
              <span>{date}</span>

              <span>·</span>

              <span className="flex items-center gap-1 whitespace-nowrap">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {rt} min read
              </span>

              {selectedBlog.category && (
                <>
                  <span>·</span>
                  <span className="text-primary font-medium whitespace-nowrap">
                    {selectedBlog.category}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

      {/* RIGHT SIDE (SHARE BUTTON) */}
      <div className="flex justify-end sm:justify-center">
        <button
          onClick={() =>
            navigator.share?.({
              title: selectedBlog.title,
              text: selectedBlog.metaDescription || "",
              url: window.location.href,
            }).catch(() => {})
          }
          className="p-2 rounded-full border border-slate-200 text-slate-400 hover:text-primary-hover hover:border-primary transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
          </svg>
        </button>
      </div>

       </div>

        {/* ── Body ── */}
        {isHtml ? (
          <div
            className="
              break-words
              [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:!mt-5 [&_h2]:!mb-2 [&_h2]:!leading-snug
              [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-slate-800 [&_h3]:!mt-4 [&_h3]:!mb-1.5 [&_h3]:!leading-snug
              [&_p]:text-[1.05rem] [&_p]:!leading-[1.1] [&_p]:text-slate-700 [&_p]:!mb-[10px]
              [&>div]:text-[1.05rem] [&>div]:!leading-[1.1] [&>div]:text-slate-700 [&>div]:!mb-[10px]
              [&_a]:text-primary-hover [&_a]:underline [&_a]:underline-offset-2 [&_a]:hover:text-primary
              [&_strong]:text-slate-900 [&_strong]:font-bold
              [&_em]:italic [&_em]:text-slate-600
              [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:!mb-[10px] [&_ul]:space-y-0.5
              [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:!mb-[10px] [&_ol]:space-y-0.5
              [&_li]:text-slate-700 [&_li]:text-[1.05rem] [&_li]:!leading-[1.1]
              [&_blockquote]:border-l-4 [&_blockquote]:border-primary [&_blockquote]:pl-5 [&_blockquote]:italic [&_blockquote]:text-slate-500 [&_blockquote]:my-3 [&_blockquote]:bg-primary/5 [&_blockquote]:py-1.5 [&_blockquote]:rounded-r-xl
              [&_hr]:border-slate-200 [&_hr]:my-5
              [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:rounded-xl [&_pre]:p-3.5 [&_pre]:overflow-x-auto [&_pre]:text-sm [&_pre]:my-3
              [&_code]:bg-slate-100 [&_code]:text-primary [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-[0.9em] [&_code]:font-mono
              [&_figure]:my-4 [&_figure]:mx-0
              [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-xl [&_img]:block
            "
            dangerouslySetInnerHTML={{ __html: renderedContent }}
          />
        ) : (
          <div className="space-y-[10px]">
            {(selectedBlog.content || "").split("\n").filter(p => p.trim()).map((para, i) => (
              <p
                key={i}
                className="text-slate-700 !leading-[1.1] break-words"
                style={{ fontSize: "1.05rem", fontFamily: "Georgia, serif" }}
              >
                {para.replace(/\s+/g, " ").trim()}
              </p>
            ))}
          </div>
        )}

        {/* Keywords */}
        {selectedBlog.keywords && (
          <div className="mt-10 pt-6 border-t border-slate-100">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-3">Tags</p>
            <div className="flex flex-wrap gap-2">
              {selectedBlog.keywords.split(",").map(k => k.trim()).filter(Boolean).map(kw => (
                <span
                  key={kw}
                  className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium hover:bg-primaryhover:text-primary transition-colors cursor-default"
                >
                  {kw}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Author card */}
        <div className="mt-10 p-2 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary-hover flex items-center justify-center text-white font-bold text-base shrink-0 shadow-sm">
            {authorInit}
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800">Written by {authorName}</p>
          </div>
        </div>

        {/* ── Recent Posts Links (replaces bottom back button) ── */}
        <RecentPostsLinks currentSlug={slug} />

      </main>

      <Footer />
    </div>
  );
}