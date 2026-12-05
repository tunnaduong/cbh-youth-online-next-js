"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  Card,
  Divider,
  Input,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Space,
  Switch,
  Tag,
  message,
} from "antd";
import {
  ArrowLeftOutlined,
  CopyOutlined,
  ReloadOutlined,
  SaveOutlined,
  SettingOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { errMsg } from "../../_components/ResourceTable";
import {
  adminGetConfessionSettings,
  adminResetConfessionSettings,
  adminUpdateConfessionSettings,
} from "@/app/Api";
import {
  CONFESSION_CATEGORIES,
  DEFAULT_CONFESSION_FOOTER_SETTINGS,
  formatConfessionBatchForFacebook,
  formatConfessionForFacebook,
  normalizeConfessionFooterSettings,
} from "@/data/confessions";

const CATEGORY_OPTIONS = CONFESSION_CATEGORIES.map((c) => ({
  value: c.value,
  label: `${c.label} (${c.hashtag})`,
}));

const SAMPLE_CONFESSIONS = [
  {
    id: 1,
    cfs_number: 128,
    category: "confession",
    content:
      "Có ai thấy cái chìa khoá móc con vịt ra nắng đổi màu rơi ở đâu không ạ, nếu nhặt được cho mình xin lại với ạ T.T",
    author_alias: "móc khoá con vịt",
  },
  {
    id: 2,
    cfs_number: 129,
    category: "crush",
    content:
      "Chúc cậu tuần mới học thật tốt và luôn giữ nụ cười trên môi nhé!",
    author_alias: null,
  },
];

async function copyTextToClipboard(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

export default function AdminConfessionSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [savedSettings, setSavedSettings] = useState(DEFAULT_CONFESSION_FOOTER_SETTINGS);
  const [form, setForm] = useState(DEFAULT_CONFESSION_FOOTER_SETTINGS);
  const [meta, setMeta] = useState({ updated_at: null, updated_by: null });

  const [previewMode, setPreviewMode] = useState("single");
  const [previewCategory, setPreviewCategory] = useState("other");

  const applyResponse = useCallback((data) => {
    const normalized = normalizeConfessionFooterSettings(data?.settings);
    setSavedSettings(normalized);
    setForm(normalized);
    setMeta({
      updated_at: data?.updated_at || null,
      updated_by: data?.updated_by || null,
    });
  }, []);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminGetConfessionSettings();
      applyResponse(res?.data || res);
    } catch (err) {
      message.error(errMsg(err, "Không thể tải cài đặt footer Confession."));
    } finally {
      setLoading(false);
    }
  }, [applyResponse]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const normalizedForm = useMemo(() => normalizeConfessionFooterSettings(form), [form]);

  const isDirty = useMemo(
    () => JSON.stringify(normalizedForm) !== JSON.stringify(savedSettings),
    [normalizedForm, savedSettings]
  );

  const previewText = useMemo(() => {
    if (previewMode === "batch") {
      return formatConfessionBatchForFacebook(SAMPLE_CONFESSIONS, {
        includeAlias: true,
        footerSettings: form,
      });
    }
    return formatConfessionForFacebook(
      {
        ...SAMPLE_CONFESSIONS[0],
        category: previewCategory,
      },
      {
        includeFooter: true,
        includeAlias: true,
        footerSettings: form,
      }
    );
  }, [previewMode, previewCategory, form]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await adminUpdateConfessionSettings(normalizedForm);
      const data = res?.data || res;
      applyResponse(data);
      message.success(data?.message || "Đã lưu cài đặt footer bài đăng Facebook!");
    } catch (err) {
      const errors = err?.response?.data?.errors;
      const first = errors && Object.values(errors)[0]?.[0];
      message.error(first || errMsg(err, "Không thể lưu cài đặt footer."));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await adminResetConfessionSettings();
      const data = res?.data || res;
      applyResponse(data);
      message.success(data?.message || "Đã khôi phục cài đặt footer về mặc định.");
    } catch (err) {
      message.error(errMsg(err, "Không thể khôi phục cài đặt mặc định."));
    } finally {
      setResetting(false);
    }
  };

  const handleCopyPreview = async () => {
    try {
      await copyTextToClipboard(previewText);
      message.success("Đã copy nội dung xem trước!");
    } catch {
      message.error("Không thể copy tự động, hãy bôi đen và copy thủ công.");
    }
  };

  const busy = saving || resetting;
  const footerDisabled = !form.footer_enabled;

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-2xl">
            <SettingOutlined className="text-primary-500 dark:text-[#6bcf60]" />
            <span>Cài đặt footer Confession Facebook</span>
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Tùy chỉnh chữ caption, đường dẫn, ghi chú bổ sung, hashtag và đường kẻ cho mọi bài confession đăng lên fanpage Facebook (tự động, theo lịch, đăng gộp và copy thủ công).
          </p>
        </div>
        <Space wrap>
          <Link href="/admin/confessions">
            <Button icon={<ArrowLeftOutlined />}>Quản lý Confession</Button>
          </Link>
          <Button icon={<ReloadOutlined />} onClick={fetchSettings} loading={loading} disabled={busy}>
            Làm mới
          </Button>
        </Space>
      </div>

      {loading ? (
        <Card className="border-gray-200 dark:border-neutral-600">
          <Skeleton active paragraph={{ rows: 8 }} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Card
              title="Tùy chỉnh nội dung footer"
              className="border-gray-200 dark:border-neutral-600"
            >
              <div className="space-y-4">
                <Alert
                  type="info"
                  showIcon
                  message="Mẹo định dạng caption & link"
                  description={
                    <div className="text-xs text-gray-600 dark:text-gray-300">
                      Mặc định link được nối ngay sau chữ caption trên cùng một dòng (hoặc xuống dòng mới nếu caption có nhiều dòng). Bạn có thể chèn{" "}
                      <code className="rounded bg-gray-100 px-1 py-0.5 font-mono dark:bg-neutral-700">
                        {"{{link}}"}
                      </code>{" "}
                      vào bất kỳ vị trí nào trong caption để đặt link đúng chỗ. Thay đổi có hiệu lực ngay cho bài đăng mới, bài gộp và các bài đã lên lịch chưa đăng.
                    </div>
                  }
                />

                <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 dark:border-neutral-600 dark:bg-neutral-800">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-gray-900 dark:text-white">
                      Hiển thị footer bài đăng Facebook
                    </div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">
                      Tắt nếu muốn chỉ đăng nội dung confession (và bút danh nếu có), không kèm phần chân bài.
                    </div>
                  </div>
                  <Switch
                    className="shrink-0"
                    checked={form.footer_enabled}
                    onChange={(checked) => updateField("footer_enabled", checked)}
                    disabled={busy}
                  />
                </div>

                <div
                  className={`space-y-4 transition-opacity ${
                    footerDisabled ? "opacity-60" : ""
                  }`}
                >
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Chữ caption / lời dẫn
                    </label>
                    <Input.TextArea
                      rows={2}
                      value={form.footer_caption}
                      onChange={(e) => updateField("footer_caption", e.target.value)}
                      maxLength={1000}
                      showCount
                      disabled={busy || footerDisabled}
                      placeholder="📩 Gửi confession ẩn danh tại:"
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Ví dụ: &ldquo;📩 Gửi confession ẩn danh tại:&rdquo; hoặc &ldquo;Gửi tâm sự tại {"{{link}}"} nhé!&rdquo;. Để trống nếu chỉ muốn hiện link.
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Link gửi confession
                    </label>
                    <Input
                      value={form.footer_link}
                      onChange={(e) => updateField("footer_link", e.target.value)}
                      maxLength={500}
                      disabled={busy || footerDisabled}
                      placeholder="https://www.chuyenbienhoa.com/confession"
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Có thể đổi sang link rút gọn (vd. cbh.onl/cfs) hoặc xóa trống để ẩn link.
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Nội dung bổ sung (tùy chọn)
                    </label>
                    <Input.TextArea
                      rows={3}
                      value={form.footer_extra_text}
                      onChange={(e) => updateField("footer_extra_text", e.target.value)}
                      maxLength={1500}
                      showCount
                      disabled={busy || footerDisabled}
                      placeholder="Ví dụ: 📱 Tải app CBH Youth Online: https://www.chuyenbienhoa.com/app"
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Hiển thị ngay dưới dòng caption &amp; link, phía trên hashtag (hỗ trợ nhiều dòng).
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Hashtag mặc định
                    </label>
                    <Input.TextArea
                      rows={2}
                      value={form.footer_hashtags}
                      onChange={(e) => updateField("footer_hashtags", e.target.value)}
                      maxLength={500}
                      showCount
                      disabled={busy || footerDisabled}
                      placeholder="#ChuyenBienHoa #CBHYouthOnline #CBHConfession"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 dark:border-neutral-600 dark:bg-neutral-800">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-gray-900 dark:text-white">
                        Tự động thêm hashtag chủ đề cho bài đơn
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">
                        Ví dụ #TamSu, #Crush, #HocTap, #HoiDap, #KyNiemCBH, #Khac (tự bỏ qua nếu đã có trong hashtag mặc định).
                      </div>
                    </div>
                    <Switch
                      className="shrink-0"
                      checked={form.footer_include_category_hashtag}
                      onChange={(checked) => updateField("footer_include_category_hashtag", checked)}
                      disabled={busy || footerDisabled}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Đường kẻ trên footer
                    </label>
                    <Input
                      value={form.footer_divider}
                      onChange={(e) => updateField("footer_divider", e.target.value)}
                      maxLength={100}
                      disabled={busy || footerDisabled}
                      placeholder="────────────────────"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Đường ngăn cách giữa các bài gộp
                    </label>
                    <Input
                      value={form.batch_separator}
                      onChange={(e) => updateField("batch_separator", e.target.value)}
                      maxLength={100}
                      disabled={busy}
                      placeholder="━━━━━━━━━━━━━━━━━━━━"
                    />
                  </div>
                </div>

                {meta.updated_at && (
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    Cập nhật lần cuối: {dayjs(meta.updated_at).format("HH:mm DD/MM/YYYY")}
                    {meta.updated_by?.username ? ` bởi @${meta.updated_by.username}` : ""}
                  </div>
                )}

                <Divider className="my-2" />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Popconfirm
                    title="Khôi phục cài đặt footer về mặc định?"
                    description="Toàn bộ tùy chỉnh hiện tại sẽ được đưa về mẫu ban đầu."
                    okText="Khôi phục"
                    okButtonProps={{ danger: true }}
                    cancelText="Hủy"
                    onConfirm={handleReset}
                  >
                    <Button
                      danger
                      icon={<UndoOutlined />}
                      loading={resetting}
                      disabled={saving}
                    >
                      Khôi phục mặc định
                    </Button>
                  </Popconfirm>

                  <Space wrap>
                    {isDirty && (
                      <Button onClick={() => setForm(savedSettings)} disabled={busy}>
                        Hủy thay đổi
                      </Button>
                    )}
                    <Button
                      type="primary"
                      icon={<SaveOutlined />}
                      loading={saving}
                      disabled={resetting || !isDirty}
                      onClick={handleSave}
                    >
                      Lưu cài đặt
                    </Button>
                  </Space>
                </div>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <Card
              title="Xem trước bài đăng"
              extra={
                isDirty ? (
                  <Tag color="gold" className="mr-0">
                    Chưa lưu thay đổi
                  </Tag>
                ) : (
                  <Tag color="green" className="mr-0">
                    Đang áp dụng
                  </Tag>
                )
              }
              className="border-gray-200 dark:border-neutral-600 lg:sticky lg:top-[84px]"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Segmented
                    value={previewMode}
                    onChange={setPreviewMode}
                    options={[
                      { label: "Bài đơn", value: "single" },
                      { label: "Bài tổng hợp", value: "batch" },
                    ]}
                  />
                  {previewMode === "single" && (
                    <Select
                      size="small"
                      className="min-w-[160px]"
                      value={previewCategory}
                      onChange={setPreviewCategory}
                      options={CATEGORY_OPTIONS}
                    />
                  )}
                </div>

                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 dark:border-neutral-600 dark:bg-neutral-800">
                  <pre className="m-0 max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-gray-800 dark:text-gray-200">
                    {previewText}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
                  <span>Độ dài: {previewText.length.toLocaleString("vi-VN")} ký tự</span>
                  <Button size="small" icon={<CopyOutlined />} onClick={handleCopyPreview}>
                    Copy xem trước
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
