"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Card,
  Checkbox,
  Col,
  Image,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Tag,
  Tooltip,
  message,
} from "antd";
import {
  CheckOutlined,
  CopyOutlined,
  DownloadOutlined,
  ExportOutlined,
  SendOutlined,
} from "@ant-design/icons";
import ResourceTable, { fmtDate, errMsg } from "../_components/ResourceTable";
import {
  adminApproveConfession,
  adminDeleteConfession,
  adminGetConfessions,
  adminGetConfessionStats,
  adminMarkConfessionPosted,
  adminUpdateConfession,
} from "@/app/Api";
import { toApiStorageUrl } from "@/utils/imageUpload";
import {
  CATEGORY_MAP,
  CONFESSION_CATEGORIES,
  CONFESSION_STATUSES,
  FACEBOOK_PAGE_URL,
  formatCfsTag,
  formatConfessionBatchForFacebook,
  formatConfessionForFacebook,
} from "@/data/confessions";

const STATUS_OPTIONS = Object.entries(CONFESSION_STATUSES).map(([value, meta]) => ({
  value,
  label: meta.label,
}));

const CATEGORY_OPTIONS = CONFESSION_CATEGORIES.map((c) => ({
  value: c.value,
  label: c.label,
}));

function resolveImageUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return toApiStorageUrl(url);
}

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

function ReviewModal({ item, nextCfsNumber, onClose, onSaved }) {
  const [status, setStatus] = useState("approved");
  const [category, setCategory] = useState("confession");
  const [cfsNumber, setCfsNumber] = useState(null);
  const [content, setContent] = useState("");
  const [authorAlias, setAuthorAlias] = useState("");
  const [facebookPostUrl, setFacebookPostUrl] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [includeAlias, setIncludeAlias] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (item) {
      setStatus(item.status === "pending" ? "approved" : item.status);
      setCategory(item.category || "confession");
      setCfsNumber(item.cfs_number ?? null);
      setContent(item.content || "");
      setAuthorAlias(item.author_alias || "");
      setFacebookPostUrl(item.facebook_post_url || "");
      setAdminNotes(item.admin_notes || "");
      setIncludeAlias(true);
    }
  }, [item]);

  const previewText = useMemo(() => {
    if (!item) return "";
    return formatConfessionForFacebook(
      {
        ...item,
        cfs_number: cfsNumber || item.cfs_number || nextCfsNumber,
        category,
        content,
        author_alias: authorAlias.trim() || null,
      },
      { includeFooter: true, includeAlias }
    );
  }, [item, cfsNumber, nextCfsNumber, category, content, authorAlias, includeAlias]);

  const handleCopy = async () => {
    try {
      await copyTextToClipboard(previewText);
      message.success("Đã copy nội dung đăng Facebook!");
    } catch {
      message.error("Không thể copy tự động, hãy bôi đen và copy thủ công.");
    }
  };

  const save = async (overrideStatus = null) => {
    if (!item) return;
    if (!content.trim()) {
      message.warning("Nội dung confession không được để trống.");
      return;
    }

    setSaving(true);
    try {
      const targetStatus = overrideStatus || status;
      const payload = {
        status: targetStatus,
        category,
        content: content.trim(),
        author_alias: authorAlias.trim() || null,
        admin_notes: adminNotes.trim() || null,
        facebook_post_url: facebookPostUrl.trim() || null,
      };
      if (cfsNumber != null) {
        payload.cfs_number = Number(cfsNumber);
      }

      const res = await adminUpdateConfession(item.id, payload);
      const updated = res?.data?.confession;
      message.success(
        updated?.cfs_number
          ? `Đã lưu (${formatCfsTag(updated.cfs_number)})`
          : "Đã cập nhật confession"
      );
      onSaved();
      onClose();
    } catch (err) {
      const errors = err?.response?.data?.errors;
      const first = errors && Object.values(errors)[0]?.[0];
      message.error(first || errMsg(err, "Cập nhật thất bại"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!item}
      title={
        item
          ? item.cfs_number
            ? `${formatCfsTag(item.cfs_number)} (ID #${item.id})`
            : `Confession #${item.id} (Chưa cấp mã)`
          : ""
      }
      onCancel={() => !saving && onClose()}
      width={720}
      destroyOnClose
      footer={[
        <Button key="cancel" disabled={saving} onClick={onClose}>
          Đóng
        </Button>,
        item?.status !== "posted" && (
          <Button
            key="posted"
            icon={<SendOutlined />}
            loading={saving}
            onClick={() => save("posted")}
          >
            Lưu & Đánh dấu đã đăng FB
          </Button>
        ),
        <Button
          key="save"
          type="primary"
          loading={saving}
          onClick={() => save()}
        >
          Lưu thay đổi
        </Button>,
      ]}
    >
      {item && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Trạng thái
              </label>
              <Select
                className="w-full"
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Chủ đề
              </label>
              <Select
                className="w-full"
                value={category}
                onChange={setCategory}
                options={CATEGORY_OPTIONS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Số #CBHCFS (để trống = tự cấp #{nextCfsNumber || 1})
              </label>
              <InputNumber
                className="w-full"
                min={1}
                value={cfsNumber}
                onChange={setCfsNumber}
                placeholder={`Tự cấp: ${nextCfsNumber || 1}`}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              Nội dung confession (có thể biên tập lại lỗi chính tả / ẩn tên nhạy cảm)
            </label>
            <Input.TextArea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={5000}
              showCount
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Bút danh / thông tin người gửi
              </label>
              <Input
                value={authorAlias}
                onChange={(e) => setAuthorAlias(e.target.value)}
                maxLength={120}
                placeholder="Ẩn danh"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Link bài đăng Facebook (tùy chọn)
              </label>
              <Input
                value={facebookPostUrl}
                onChange={(e) => setFacebookPostUrl(e.target.value)}
                placeholder="https://www.facebook.com/cbhyouthonline/posts/..."
              />
            </div>
          </div>

          {item.image_urls?.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-medium text-gray-600 dark:text-gray-300">
                Ảnh đính kèm ({item.image_urls.length}) — bấm ảnh để xem lớn hoặc tải về đăng Facebook
              </div>
              <Image.PreviewGroup>
                <Space wrap size="middle">
                  {item.image_urls.map((rawUrl, idx) => {
                    const resolved = resolveImageUrl(rawUrl);
                    return (
                      <div key={rawUrl} className="flex flex-col items-center gap-1">
                        <Image
                          src={resolved}
                          width={96}
                          height={96}
                          style={{ objectFit: "cover", borderRadius: 8 }}
                          alt={`Ảnh đính kèm ${idx + 1}`}
                        />
                        <a
                          href={resolved}
                          target="_blank"
                          rel="noreferrer"
                          download
                          className="text-xs"
                        >
                          <DownloadOutlined /> Tải ảnh {idx + 1}
                        </a>
                      </div>
                    );
                  })}
                </Space>
              </Image.PreviewGroup>
            </div>
          )}

          {/* Ready-to-paste Facebook post preview */}
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-neutral-600 dark:bg-neutral-800">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                Mẫu bài đăng Facebook
              </span>
              <div className="flex items-center gap-3">
                {authorAlias.trim() && (
                  <Checkbox
                    checked={includeAlias}
                    onChange={(e) => setIncludeAlias(e.target.checked)}
                  >
                    <span className="text-xs">Kèm bút danh</span>
                  </Checkbox>
                )}
                <Button size="small" icon={<CopyOutlined />} onClick={handleCopy}>
                  Copy bài mẫu
                </Button>
              </div>
            </div>
            <pre className="m-0 max-h-48 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-gray-800 dark:text-gray-200">
              {previewText}
            </pre>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              Ghi chú nội bộ / lý do từ chối
            </label>
            <Input.TextArea
              rows={2}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              maxLength={2000}
              placeholder="Ghi chú cho các quản trị viên khác..."
            />
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
            <span>Gửi lúc: {fmtDate(item.created_at)}</span>
            {item.reviewed_at && (
              <span>
                Cập nhật: {fmtDate(item.reviewed_at)}
                {item.reviewer?.username ? ` bởi ${item.reviewer.username}` : ""}
              </span>
            )}
            {item.posted_at && <span>Đăng FB lúc: {fmtDate(item.posted_at)}</span>}
          </div>
        </div>
      )}
    </Modal>
  );
}

function BatchCopyModal({ open, items, onClose, onMarkedPosted }) {
  const [includeAlias, setIncludeAlias] = useState(true);
  const [marking, setMarking] = useState(false);

  const sortedItems = useMemo(() => {
    return [...(items || [])].sort((a, b) => {
      if (a.cfs_number && b.cfs_number) return a.cfs_number - b.cfs_number;
      if (a.cfs_number) return -1;
      if (b.cfs_number) return 1;
      return a.id - b.id;
    });
  }, [items]);

  const unnumberedCount = sortedItems.filter((it) => !it.cfs_number).length;
  const combinedText = useMemo(
    () => formatConfessionBatchForFacebook(sortedItems, { includeAlias }),
    [sortedItems, includeAlias]
  );

  const handleCopy = async () => {
    try {
      await copyTextToClipboard(combinedText);
      message.success(`Đã copy bài tổng hợp (${sortedItems.length} confession)!`);
    } catch {
      message.error("Không thể copy tự động, hãy bôi đen và copy thủ công.");
    }
  };

  const handleMarkAllPosted = async () => {
    setMarking(true);
    try {
      for (const it of sortedItems) {
        if (it.status !== "posted") {
          await adminMarkConfessionPosted(it.id);
        }
      }
      message.success(`Đã đánh dấu ${sortedItems.length} confession là Đã đăng Facebook.`);
      onMarkedPosted();
      onClose();
    } catch (err) {
      message.error(errMsg(err, "Có lỗi khi cập nhật trạng thái."));
    } finally {
      setMarking(false);
    }
  };

  return (
    <Modal
      open={open}
      title={`Copy bài tổng hợp (${sortedItems.length} confession)`}
      onCancel={() => !marking && onClose()}
      width={720}
      footer={[
        <Button key="close" disabled={marking} onClick={onClose}>
          Đóng
        </Button>,
        <Button
          key="mark-posted"
          icon={<SendOutlined />}
          loading={marking}
          onClick={handleMarkAllPosted}
        >
          Đánh dấu tất cả đã đăng FB
        </Button>,
        <Button key="copy" type="primary" icon={<CopyOutlined />} onClick={handleCopy}>
          Copy nội dung
        </Button>,
      ]}
    >
      <div className="flex flex-col gap-3">
        {unnumberedCount > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            Có {unnumberedCount} bài chưa được duyệt nên chưa có mã #CBHCFS (hiện là #CBHCFS?). Bạn nên bấm &ldquo;Duyệt&rdquo; trước để cấp số thứ tự tự động, hoặc bấm &ldquo;Đánh dấu tất cả đã đăng FB&rdquo; sau khi đăng.
          </div>
        )}
        <div className="flex items-center justify-between">
          <Checkbox
            checked={includeAlias}
            onChange={(e) => setIncludeAlias(e.target.checked)}
          >
            <span className="text-sm">Hiển thị bút danh (nếu người gửi có điền)</span>
          </Checkbox>
          <a
            href={FACEBOOK_PAGE_URL}
            target="_blank"
            rel="noreferrer"
            className="text-xs"
          >
            Mở fanpage Facebook <ExportOutlined />
          </a>
        </div>
        <Input.TextArea
          readOnly
          value={combinedText}
          rows={14}
          className="font-sans text-sm"
        />
      </div>
    </Modal>
  );
}

export default function AdminConfessionsPage() {
  const tableRef = useRef();
  const [stats, setStats] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadStats = () =>
    adminGetConfessionStats()
      .then((res) => setStats(res.data))
      .catch(() => {});

  useEffect(() => {
    loadStats();
  }, []);

  const reload = () => {
    tableRef.current?.reload();
    loadStats();
    setSelectedRowKeys([]);
    setSelectedRows([]);
  };

  const handleQuickApprove = async (record) => {
    setBusyId(record.id);
    try {
      const res = await adminApproveConfession(record.id);
      const updated = res?.data?.confession;
      message.success(
        updated?.cfs_number
          ? `Đã duyệt & cấp mã ${formatCfsTag(updated.cfs_number)}`
          : "Đã duyệt confession"
      );
      reload();
    } catch (err) {
      message.error(errMsg(err, "Duyệt thất bại"));
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickCopy = async (record) => {
    try {
      const text = formatConfessionForFacebook(record, { includeFooter: true, includeAlias: true });
      await copyTextToClipboard(text);
      message.success(
        record.cfs_number
          ? `Đã copy ${formatCfsTag(record.cfs_number)} để dán lên Facebook!`
          : "Đã copy nội dung confession!"
      );
    } catch {
      message.error("Không thể copy vào bộ nhớ tạm.");
    }
  };

  const handleDelete = async (id) => {
    try {
      await adminDeleteConfession(id);
      message.success("Đã xóa confession");
      reload();
    } catch (err) {
      message.error(errMsg(err, "Xóa thất bại"));
    }
  };

  const columns = [
    {
      title: "Mã",
      dataIndex: "cfs_number",
      width: 120,
      render: (num, r) => (
        <div>
          {num ? (
            <Tag color="green" className="font-semibold">
              {formatCfsTag(num)}
            </Tag>
          ) : (
            <Tag>Chưa cấp</Tag>
          )}
          <div className="mt-0.5 text-[11px] text-gray-400">ID #{r.id}</div>
        </div>
      ),
    },
    {
      title: "Chủ đề",
      dataIndex: "category",
      width: 130,
      render: (v) => {
        const cat = CATEGORY_MAP[v];
        return <Tag color={cat?.tagColor || "default"}>{cat?.label || v}</Tag>;
      },
    },
    {
      title: "Nội dung",
      dataIndex: "content",
      render: (v, r) => (
        <button
          type="button"
          className="max-w-[380px] text-left"
          onClick={() => setSelectedItem(r)}
        >
          <div className="line-clamp-2 whitespace-pre-wrap text-sm">{v}</div>
          {r.image_urls?.length > 0 && (
            <div className="mt-1 text-xs text-gray-400">
              {r.image_urls.length} ảnh đính kèm
            </div>
          )}
        </button>
      ),
    },
    {
      title: "Người gửi",
      dataIndex: "author_alias",
      width: 150,
      render: (v) =>
        v ? (
          <span className="inline-block max-w-[140px] truncate" title={v}>
            {v}
          </span>
        ) : (
          <Tag>Ẩn danh</Tag>
        ),
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      width: 165,
      render: (v, r) => {
        const meta = CONFESSION_STATUSES[v] || { label: v, color: "default" };
        return (
          <div className="flex flex-col gap-1">
            <Tag color={meta.color} className="w-fit">
              {meta.label}
            </Tag>
            {r.facebook_post_url && (
              <a
                href={r.facebook_post_url}
                target="_blank"
                rel="noreferrer"
                className="text-xs"
              >
                Xem bài FB <ExportOutlined />
              </a>
            )}
          </div>
        );
      },
    },
    { title: "Gửi lúc", dataIndex: "created_at", render: fmtDate, width: 155 },
    {
      title: "",
      key: "actions",
      fixed: "right",
      render: (_, r) => (
        <Space size="small">
          {r.status === "pending" && (
            <Tooltip title="Duyệt & cấp mã #CBHCFS tự động">
              <Button
                size="small"
                type="primary"
                icon={<CheckOutlined />}
                loading={busyId === r.id}
                onClick={() => handleQuickApprove(r)}
              >
                Duyệt
              </Button>
            </Tooltip>
          )}
          <Tooltip title="Copy nội dung định dạng sẵn để đăng Facebook">
            <Button size="small" icon={<CopyOutlined />} onClick={() => handleQuickCopy(r)}>
              Copy
            </Button>
          </Tooltip>
          <Button size="small" onClick={() => setSelectedItem(r)}>
            Xem
          </Button>
          <Popconfirm
            title="Xóa confession này?"
            okText="Xóa"
            okButtonProps={{ danger: true }}
            cancelText="Hủy"
            onConfirm={() => handleDelete(r.id)}
          >
            <Button size="small" danger>
              Xóa
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      {stats && (
        <div className="mx-auto w-full max-w-[1280px] px-4 pt-6 sm:px-6">
          <Row gutter={[16, 16]}>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Tổng số" value={stats.total} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Chờ duyệt" value={stats.by_status?.pending ?? 0} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Đã duyệt" value={stats.by_status?.approved ?? 0} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Đã đăng FB" value={stats.by_status?.posted ?? 0} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Từ chối" value={stats.by_status?.rejected ?? 0} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic
                  title="Mã tiếp theo"
                  value={formatCfsTag(stats.next_cfs_number || 1)}
                />
              </Card>
            </Col>
          </Row>
        </div>
      )}

      <ResourceTable
        ref={tableRef}
        title="Quản lý CBH Confession"
        fetcher={adminGetConfessions}
        columns={columns}
        extra={
          <Space wrap>
            {selectedRows.length > 0 && (
              <Button
                type="primary"
                icon={<CopyOutlined />}
                onClick={() => setBatchOpen(true)}
              >
                Copy bài tổng hợp ({selectedRows.length})
              </Button>
            )}
            <Button
              href="/confession"
              target="_blank"
              icon={<ExportOutlined />}
            >
              Trang gửi CFS
            </Button>
            <Button
              href={FACEBOOK_PAGE_URL}
              target="_blank"
              icon={<ExportOutlined />}
            >
              Fanpage Facebook
            </Button>
          </Space>
        }
        rowSelection={{
          selectedRowKeys,
          onChange: (keys, rows) => {
            setSelectedRowKeys(keys);
            setSelectedRows(rows);
          },
        }}
        filters={[
          { key: "search", type: "search", placeholder: "Tìm nội dung, bút danh, mã #CBHCFS..." },
          { key: "status", type: "select", placeholder: "Trạng thái", options: STATUS_OPTIONS },
          { key: "category", type: "select", placeholder: "Chủ đề", options: CATEGORY_OPTIONS },
        ]}
        defaultFilters={{ status: "pending" }}
      />

      <ReviewModal
        item={selectedItem}
        nextCfsNumber={stats?.next_cfs_number || 1}
        onClose={() => setSelectedItem(null)}
        onSaved={reload}
      />

      <BatchCopyModal
        open={batchOpen}
        items={selectedRows}
        onClose={() => setBatchOpen(false)}
        onMarkedPosted={reload}
      />
    </>
  );
}
