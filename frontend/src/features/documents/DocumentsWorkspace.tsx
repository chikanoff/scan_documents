import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, message } from "antd";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  FolderOpenOutlined,
  SyncOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { api } from "../../shared/api/client";
import type { DocumentListItem, HealthOut } from "../../shared/api/types";
import { DocumentsList, type StatusFilter } from "./DocumentsList";
import { UploadZone } from "./UploadZone";
import { useAuth } from "../../shared/auth";
import { PageHeader } from "../../shared/ui/PageHeader";
import { StatCard } from "../../shared/ui/StatCard";

export function DocumentsWorkspace() {
  const { user } = useAuth();
  const [items, setItems] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [health, setHealth] = useState<HealthOut | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");

  const load = useCallback(async () => {
    const [docs, healthOut] = await Promise.all([
      api.listDocuments(),
      api.health().catch(() => null),
    ]);
    setItems(docs);
    setHealth(healthOut);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        await load();
      } catch (error) {
        message.error(
          error instanceof Error
            ? error.message
            : "Не удалось загрузить список",
        );
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  const hasActive = items.some(
    (item) => item.status === "pending" || item.status === "processing",
  );

  useEffect(() => {
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      load().catch(() => undefined);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [hasActive, load]);

  const onUpload = async (files: File[]) => {
    try {
      setUploading(true);
      await api.uploadDocuments(files);
      message.success(`Загружено файлов: ${files.length}`);
      await load();
    } catch (error) {
      message.error(error instanceof Error ? error.message : "Ошибка загрузки");
    } finally {
      setUploading(false);
    }
  };

  const onDelete = useCallback(
    async (id: string) => {
      try {
        setDeletingId(id);
        await api.deleteDocument(id);
        message.success("Документ удалён");
        await load();
      } catch (error) {
        message.error(
          error instanceof Error ? error.message : "Не удалось удалить",
        );
      } finally {
        setDeletingId(null);
      }
    },
    [load],
  );

  const counts = useMemo(
    () => ({
      total: items.length,
      active: items.filter(
        (item) => item.status === "pending" || item.status === "processing",
      ).length,
      review: items.filter((item) => item.status === "needs_review").length,
      ready: items.filter((item) => item.status === "ready").length,
      error: items.filter((item) => item.status === "error").length,
    }),
    [items],
  );

  const onDownloadJson = useCallback(async (ids: string[]) => {
    setExporting(true);
    try {
      await api.downloadDocumentsJson(ids);
    } finally {
      setExporting(false);
    }
  }, []);

  const toggleStatus = (next: StatusFilter) =>
    setStatus((prev) => (prev === next ? "all" : next));

  return (
    <div>
      <PageHeader
        eyebrow="Рабочее пространство"
        title="Документы"
        subtitle="Загрузите сканы документов. Сервис оцифрует их, определит тип документа и покажет, где нужна проверка. В результате вы получите электронный вариант документа."
      />

      <div className="stat-grid">
        <StatCard
          label="Всего"
          value={counts.total}
          icon={<FolderOpenOutlined />}
          tone="neutral"
          hint="в системе"
          active={status === "all"}
          onClick={() => setStatus("all")}
        />
        <StatCard
          label="В обработке"
          value={counts.active}
          icon={<SyncOutlined spin={counts.active > 0} />}
          tone="active"
          hint="сейчас в работе"
          active={status === "active"}
          onClick={() => toggleStatus("active")}
        />
        <StatCard
          label="Нужна проверка"
          value={counts.review}
          icon={<WarningOutlined />}
          tone="warning"
          hint="требуют внимания"
          active={status === "needs_review"}
          onClick={() => toggleStatus("needs_review")}
        />
        <StatCard
          label="Готово"
          value={counts.ready}
          icon={<CheckCircleOutlined />}
          tone="success"
          hint="распознаны"
          active={status === "ready"}
          onClick={() => toggleStatus("ready")}
        />
        <StatCard
          label="Ошибки"
          value={counts.error}
          icon={<CloseCircleOutlined />}
          tone="error"
          hint="не удалось"
          active={status === "error"}
          onClick={() => toggleStatus("error")}
        />
      </div>

      {health && !health.chandra.startsWith("ok") && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 20 }}
          message="Распознавание сейчас недоступно"
          description="Документы можно загружать. Они будут обработаны запасным способом, это может занять больше времени."
        />
      )}

      <UploadZone loading={uploading} onUpload={onUpload} />

      <DocumentsList
        items={items}
        loading={loading}
        deletingId={deletingId}
        exporting={exporting}
        showOwner={user?.role === "admin"}
        status={status}
        onDelete={onDelete}
        onDownloadJson={onDownloadJson}
      />
    </div>
  );
}
