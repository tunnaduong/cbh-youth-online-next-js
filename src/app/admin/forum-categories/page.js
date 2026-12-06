"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  message,
} from "antd";
import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { fmtDate, errMsg } from "../_components/ResourceTable";
import {
  adminGetForumCategories,
  adminSaveForumCategory,
  adminDeleteForumCategory,
  adminGetForumSubforums,
  adminSaveForumSubforum,
  adminDeleteForumSubforum,
} from "@/app/Api";

const ROLE_OPTIONS = [
  { value: "", label: "Tất cả (Công khai)" },
  { value: "admin", label: "Admin" },
  { value: "moderator", label: "Moderator" },
  { value: "verified_student", label: "Học sinh đã xác minh" },
];

export default function AdminForumCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [subforums, setSubforums] = useState([]);
  const [loadingCats, setLoadingCats] = useState(false);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [catSearch, setCatSearch] = useState("");
  const [subSearch, setSubSearch] = useState("");
  const [filterCatId, setFilterCatId] = useState(undefined);

  const [editingCat, setEditingCat] = useState(null);
  const [savingCat, setSavingCat] = useState(false);
  const [catForm] = Form.useForm();

  const [editingSub, setEditingSub] = useState(null);
  const [savingSub, setSavingSub] = useState(false);
  const [subForm] = Form.useForm();

  const loadCategories = useCallback(async () => {
    setLoadingCats(true);
    try {
      const res = await adminGetForumCategories(catSearch ? { search: catSearch } : undefined);
      setCategories(res.data?.categories || []);
    } catch (err) {
      message.error(errMsg(err, "Không thể tải danh mục"));
    } finally {
      setLoadingCats(false);
    }
  }, [catSearch]);

  const loadSubforums = useCallback(async () => {
    setLoadingSubs(true);
    try {
      const params = {};
      if (subSearch) params.search = subSearch;
      if (filterCatId) params.main_category_id = filterCatId;
      const res = await adminGetForumSubforums(params);
      setSubforums(res.data?.subforums || []);
    } catch (err) {
      message.error(errMsg(err, "Không thể tải diễn đàn con"));
    } finally {
      setLoadingSubs(false);
    }
  }, [subSearch, filterCatId]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    loadSubforums();
  }, [loadSubforums]);

  const openCatForm = (row) => {
    setEditingCat(row || {});
    catForm.setFieldsValue({
      name: row?.name || "",
      slug: row?.slug || "",
      description: row?.description || "",
      seo_description: row?.seo_description || "",
      arrange: row?.arrange ?? categories.length + 1,
      role_restriction: row?.role_restriction || "",
      background_image: row?.background_image || "",
    });
  };

  const saveCategory = async () => {
    const values = await catForm.validateFields();
    setSavingCat(true);
    try {
      const payload = {
        ...values,
        role_restriction: values.role_restriction || null,
        background_image: values.background_image || null,
      };
      await adminSaveForumCategory(editingCat.id, payload);
      message.success("Đã lưu danh mục");
      setEditingCat(null);
      loadCategories();
      loadSubforums();
    } catch (err) {
      message.error(errMsg(err, "Lưu danh mục thất bại"));
    } finally {
      setSavingCat(false);
    }
  };

  const openSubForm = (row) => {
    setEditingSub(row || {});
    subForm.setFieldsValue({
      name: row?.name || "",
      main_category_id: row?.main_category_id || categories[0]?.id,
      description: row?.description || "",
      seo_description: row?.seo_description || "",
      arrange: row?.arrange ?? subforums.length + 1,
      role_restriction: row?.role_restriction || "",
      background_image: row?.background_image || "",
      active: row?.active !== undefined ? Boolean(row.active) : true,
      pinned: row?.pinned !== undefined ? Boolean(row.pinned) : false,
    });
  };

  const saveSubforum = async () => {
    const values = await subForm.validateFields();
    setSavingSub(true);
    try {
      const payload = {
        ...values,
        role_restriction: values.role_restriction || null,
        background_image: values.background_image || null,
      };
      await adminSaveForumSubforum(editingSub.id, payload);
      message.success("Đã lưu diễn đàn con");
      setEditingSub(null);
      loadSubforums();
      loadCategories();
    } catch (err) {
      message.error(errMsg(err, "Lưu diễn đàn con thất bại"));
    } finally {
      setSavingSub(false);
    }
  };

  const catColumns = [
    { title: "Thứ tự", dataIndex: "arrange", width: 80, align: "center" },
    { title: "Tên danh mục", dataIndex: "name", width: 220 },
    { title: "Slug", dataIndex: "slug", width: 180, render: (v) => <code>{v}</code> },
    {
      title: "Mô tả",
      dataIndex: "description",
      render: (v) => (
        <div className="max-w-[280px] truncate" title={v}>
          {v || "-"}
        </div>
      ),
    },
    { title: "Diễn đàn con", dataIndex: "subforums_count", width: 120, align: "center" },
    {
      title: "Giới hạn quyền",
      dataIndex: "role_restriction",
      width: 140,
      render: (v) => (v ? <Tag color="orange">{v}</Tag> : <Tag>Công khai</Tag>),
    },
    { title: "Ngày tạo", dataIndex: "created_at", width: 150, render: fmtDate },
    {
      title: "",
      key: "actions",
      fixed: "right",
      width: 140,
      render: (_, c) => (
        <Space>
          <Button size="small" onClick={() => openCatForm(c)}>
            Sửa
          </Button>
          <Popconfirm
            title="Xóa danh mục này?"
            okText="Xóa"
            okButtonProps={{ danger: true }}
            cancelText="Hủy"
            onConfirm={async () => {
              try {
                await adminDeleteForumCategory(c.id);
                message.success("Đã xóa danh mục");
                loadCategories();
              } catch (err) {
                message.error(errMsg(err, "Xóa thất bại"));
              }
            }}
          >
            <Button size="small" danger>
              Xóa
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const subColumns = [
    { title: "Thứ tự", dataIndex: "arrange", width: 80, align: "center" },
    { title: "Tên diễn đàn con", dataIndex: "name", width: 220 },
    {
      title: "Danh mục chính",
      dataIndex: ["main_category", "name"],
      width: 180,
      render: (_, r) => r.main_category?.name || r.mainCategory?.name || "-",
    },
    { title: "Bài viết", dataIndex: "topics_count", width: 100, align: "center" },
    {
      title: "Trạng thái",
      dataIndex: "active",
      width: 110,
      render: (v) => (v ? <Tag color="green">Hoạt động</Tag> : <Tag color="red">Ẩn</Tag>),
    },
    {
      title: "Ghim",
      dataIndex: "pinned",
      width: 90,
      render: (v) => (v ? <Tag color="blue">Đã ghim</Tag> : "-"),
    },
    {
      title: "Giới hạn quyền",
      dataIndex: "role_restriction",
      width: 140,
      render: (v) => (v ? <Tag color="orange">{v}</Tag> : <Tag>Công khai</Tag>),
    },
    {
      title: "",
      key: "actions",
      fixed: "right",
      width: 140,
      render: (_, s) => (
        <Space>
          <Button size="small" onClick={() => openSubForm(s)}>
            Sửa
          </Button>
          <Popconfirm
            title="Xóa diễn đàn con này?"
            okText="Xóa"
            okButtonProps={{ danger: true }}
            cancelText="Hủy"
            onConfirm={async () => {
              try {
                await adminDeleteForumSubforum(s.id);
                message.success("Đã xóa diễn đàn con");
                loadSubforums();
                loadCategories();
              } catch (err) {
                message.error(errMsg(err, "Xóa thất bại"));
              }
            }}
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
    <Card title="Quản lý danh mục diễn đàn">
      <Tabs
        items={[
          {
            key: "categories",
            label: `Danh mục chính (${categories.length})`,
            children: (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <Space>
                    <Input.Search
                      placeholder="Tìm theo tên, slug, mô tả..."
                      allowClear
                      onSearch={(v) => setCatSearch(v)}
                      style={{ width: 260 }}
                    />
                    <Button icon={<ReloadOutlined />} onClick={loadCategories} loading={loadingCats} />
                  </Space>
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => openCatForm(null)}>
                    Thêm danh mục
                  </Button>
                </div>
                <Table
                  rowKey="id"
                  loading={loadingCats}
                  columns={catColumns}
                  dataSource={categories}
                  scroll={{ x: 900 }}
                  pagination={{ pageSize: 15 }}
                />
              </>
            ),
          },
          {
            key: "subforums",
            label: `Diễn đàn con (${subforums.length})`,
            children: (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <Space wrap>
                    <Input.Search
                      placeholder="Tìm theo tên, mô tả..."
                      allowClear
                      onSearch={(v) => setSubSearch(v)}
                      style={{ width: 240 }}
                    />
                    <Select
                      allowClear
                      placeholder="Lọc theo danh mục chính"
                      style={{ width: 220 }}
                      value={filterCatId}
                      onChange={(v) => setFilterCatId(v)}
                      options={categories.map((c) => ({ value: c.id, label: c.name }))}
                    />
                    <Button icon={<ReloadOutlined />} onClick={loadSubforums} loading={loadingSubs} />
                  </Space>
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => openSubForm(null)}>
                    Thêm diễn đàn con
                  </Button>
                </div>
                <Table
                  rowKey="id"
                  loading={loadingSubs}
                  columns={subColumns}
                  dataSource={subforums}
                  scroll={{ x: 960 }}
                  pagination={{ pageSize: 15 }}
                />
              </>
            ),
          },
        ]}
      />

      <Modal
        open={!!editingCat}
        title={editingCat?.id ? "Sửa danh mục chính" : "Thêm danh mục chính"}
        onCancel={() => setEditingCat(null)}
        onOk={saveCategory}
        confirmLoading={savingCat}
        okText="Lưu"
        cancelText="Hủy"
      >
        <Form form={catForm} layout="vertical">
          <Form.Item name="name" label="Tên danh mục" rules={[{ required: true, message: "Vui lòng nhập tên" }]}>
            <Input />
          </Form.Item>
          <Form.Item name="slug" label="Slug (tự động nếu để trống)">
            <Input />
          </Form.Item>
          <Form.Item name="arrange" label="Thứ tự hiển thị">
            <InputNumber min={0} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="role_restriction" label="Giới hạn quyền truy cập">
            <Select options={ROLE_OPTIONS} />
          </Form.Item>
          <Form.Item name="background_image" label="Ảnh nền (URL)">
            <Input placeholder="https://..." />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="seo_description" label="Mô tả SEO">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={!!editingSub}
        title={editingSub?.id ? "Sửa diễn đàn con" : "Thêm diễn đàn con"}
        onCancel={() => setEditingSub(null)}
        onOk={saveSubforum}
        confirmLoading={savingSub}
        okText="Lưu"
        cancelText="Hủy"
      >
        <Form form={subForm} layout="vertical">
          <Form.Item
            name="main_category_id"
            label="Danh mục chính"
            rules={[{ required: true, message: "Vui lòng chọn danh mục chính" }]}
          >
            <Select options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          </Form.Item>
          <Form.Item name="name" label="Tên diễn đàn con" rules={[{ required: true, message: "Vui lòng nhập tên" }]}>
            <Input />
          </Form.Item>
          <Form.Item name="arrange" label="Thứ tự hiển thị">
            <InputNumber min={0} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="role_restriction" label="Giới hạn quyền truy cập">
            <Select options={ROLE_OPTIONS} />
          </Form.Item>
          <Form.Item name="background_image" label="Ảnh nền (URL)">
            <Input placeholder="https://..." />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="seo_description" label="Mô tả SEO">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Space size="large">
            <Form.Item name="active" label="Hoạt động" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="pinned" label="Ghim" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </Card>
  );
}
