import { create } from "zustand";
import useAdminAuthStore from "@/store/adminAuthStore";

const ADMIN_BASE  = `${import.meta.env.VITE_BACKEND_URL}/api/admin/blogs`;
const PUBLIC_BASE = `${import.meta.env.VITE_BACKEND_URL}/api/blog`;

// ── Response extractors ───────────────────────────────────────────────────────
const extractList = (data) =>
  data?.data?.blogs ??
  data?.blogs ??
  data?.data?.items ??
  data?.items ??
  (Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []);

const extractItem = (data) => {
  if (data?.data?.id || data?.data?.slug || data?.data?.title) return data.data;
  if (data?.data?.blog) return data.data.blog;
  if (data?.blog) return data.blog;
  if (Array.isArray(data?.data) && data.data.length > 0) return data.data[0];
  if (Array.isArray(data) && data.length > 0) return data[0];
  return data?.data ?? data;
};

const extractPagination = (data) => data?.data?.pagination ?? data?.pagination ?? null;

const useBlogStore = create((set, get) => ({
  // ── State ───────────────────────────────────────────────────────────────────
  blogList:     [],
  selectedBlog: null,
  pagination:   null,
  isLoading:    false,
  isSubmitting: false,
  error:        null,
  filters: {
    page:        1,
    limit:       20,
    isPublished: undefined,
    category:    undefined,
    search:      "",
  },

  // ── Helpers ─────────────────────────────────────────────────────────────────
  setFilters:      (f) => set((s) => ({ filters: { ...s.filters, ...f } })),
  clearError:      ()  => set({ error: null }),
  setSelectedBlog: (b) => set({ selectedBlog: b }),
  reset:           ()  => set({ blogList: [], selectedBlog: null, pagination: null, error: null }),

  _fetch: (url, options = {}) =>
    useAdminAuthStore.getState().fetchWithAuth(url, options),

  _buildAdminQuery: (overrides = {}) => {
    const { filters } = get();
    const merged = { ...filters, ...overrides };
    const p = new URLSearchParams();

    if (merged.page)                        p.set("page",        String(merged.page));
    if (merged.limit)                       p.set("limit",       String(merged.limit));
    if (merged.isPublished !== undefined)   p.set("isPublished", String(merged.isPublished));
    if (merged.category)                    p.set("category",    merged.category);
    if (merged.search)                      p.set("search",      merged.search);

    const qs = p.toString();
    return qs ? `?${qs}` : "";
  },

  _buildPublicQuery: (params = {}) => {
    const p = new URLSearchParams();
    p.set("page",  String(params.page || 1));
    p.set("limit", String(params.limit || 12));
    if (params.category && params.category !== "All") p.set("category", params.category);
    const qs = p.toString();
    return qs ? `?${qs}` : "";
  },

  // ── ADMIN: Get all blogs (drafts + published) ────────────────────────────────
  fetchAdminBlogs: async (overrides = {}) => {
    set({ isLoading: true, error: null });
    try {
      const data = await get()._fetch(
        `${ADMIN_BASE}${get()._buildAdminQuery(overrides)}`
      );
      set({
        blogList:   extractList(data),
        pagination: extractPagination(data),
        isLoading:  false,
      });
    } catch (err) {
      set({ error: err.message, isLoading: false, blogList: [] });
    }
  },

  // ── ADMIN: Get single blog by ID ─────────────────────────────────────────────
  fetchAdminBlogById: async (id) => {
    set({ isLoading: true, error: null, selectedBlog: null });

    const existing = get().blogList.find((b) => b.id === id);
    if (existing) {
      set({ selectedBlog: existing, isLoading: false });
      return existing;
    }

    try {
      const data = await get()._fetch(`${ADMIN_BASE}/${id}`);
      const blog = extractItem(data);
      set({ selectedBlog: blog, isLoading: false });
      return blog;
    } catch (err) {
      set({ error: err.message, isLoading: false });
      return null;
    }
  },

  // ── ADMIN: Create blog (published or draft via publishNow flag) ───────────────
  createBlog: async (payload) => {
    set({ isSubmitting: true, error: null });
    try {
      const data = await get()._fetch(ADMIN_BASE, {
        method: "POST",
        body:   JSON.stringify(payload),
      });
      if (data?.success === false || data?.status === "fail" || data?.status === "error" || (data?.error && !data?.data)) {
        throw new Error(data?.message || data?.error || "Failed to create post");
      }
      const created = extractItem(data);
      if (!created || (!created.id && !created._id && !created.title)) {
        throw new Error(data?.message || data?.error || "Failed to create post");
      }
      set((s) => ({
        blogList:     [created, ...s.blogList],
        isSubmitting: false,
      }));
      return created;
    } catch (err) {
      set({ error: err.message, isSubmitting: false });
      return null;
    }
  },

  // ── ADMIN: Save as draft (publishNow: false) ──────────────────────────────────
  saveDraft: async (payload) => {
    return get().createBlog({ ...payload, isPublished: false, publishNow: false });
  },

  // ── ADMIN: Update blog (title, content, meta, etc.) ──────────────────────────
  updateBlog: async (id, payload) => {
    set({ isSubmitting: true, error: null });
    try {
      const data = await get()._fetch(`${ADMIN_BASE}/${id}`, {
        method: "PUT",
        body:   JSON.stringify(payload),
      });
      if (data?.success === false || data?.status === "fail" || data?.status === "error" || (data?.error && !data?.data)) {
        throw new Error(data?.message || data?.error || "Failed to update post");
      }
      const updated = extractItem(data);
      set((s) => ({
        blogList:     s.blogList.map((b) => (b.id === id ? updated : b)),
        selectedBlog: s.selectedBlog?.id === id ? updated : s.selectedBlog,
        isSubmitting: false,
      }));
      return updated;
    } catch (err) {
      set({ error: err.message, isSubmitting: false });
      return null;
    }
  },

  // ── ADMIN: Publish a draft ────────────────────────────────────────────────────
  publishBlog: async (id) => {
    return get().updateBlog(id, { isPublished: true });
  },

  // ── ADMIN: Unpublish a blog ───────────────────────────────────────────────────
  unpublishBlog: async (id) => {
    return get().updateBlog(id, { isPublished: false });
  },

  // ── ADMIN: Delete a blog ──────────────────────────────────────────────────────
  deleteBlog: async (id) => {
    set({ isSubmitting: true, error: null });
    try {
      await get()._fetch(`${ADMIN_BASE}/${id}`, { method: "DELETE" });
      set((s) => ({
        blogList:     s.blogList.filter((b) => b.id !== id),
        selectedBlog: s.selectedBlog?.id === id ? null : s.selectedBlog,
        isSubmitting: false,
      }));
      return true;
    } catch (err) {
      set({ error: err.message, isSubmitting: false });
      return false;
    }
  },

  // ── PUBLIC: Get published blogs (with optional category / pagination) ─────────
  // Does NOT require auth — uses plain fetch
  fetchPublicBlogs: async (params = {}) => {
    set({ isLoading: true, error: null });
    try {
      const res  = await fetch(`${PUBLIC_BASE}${get()._buildPublicQuery(params)}`);
      if (!res.ok) throw new Error(`Failed to fetch blogs (${res.status})`);
      const data = await res.json();
      set({
        blogList:   extractList(data),
        pagination: extractPagination(data),
        isLoading:  false,
      });
    } catch (err) {
      set({ error: err.message, isLoading: false, blogList: [] });
    }
  },

  // ── PUBLIC: Read single blog by slug (SEO page) ───────────────────────────────
  fetchBlogBySlug: async (slug) => {
    set({ isLoading: true, error: null });

    const existing = get().blogList.find((b) => b.slug === slug || b.id === slug);
    if (existing) {
      set({ selectedBlog: existing, isLoading: false });
    }

    try {
      const res = await fetch(`${PUBLIC_BASE}/${encodeURIComponent(slug)}`);
      if (!res.ok) {
        if (existing) return existing;
        throw new Error(`Blog not found (${res.status})`);
      }
      const data = await res.json();
      const blog = extractItem(data);
      if (!blog || (!blog.id && !blog.title && !blog.content)) {
        if (existing) return existing;
        throw new Error("Blog content not available");
      }
      set({ selectedBlog: blog, isLoading: false, error: null });
      return blog;
    } catch (err) {
      if (!existing) {
        set({ error: err.message, isLoading: false, selectedBlog: null });
      }
      return existing || null;
    }
  },
}));

export default useBlogStore;