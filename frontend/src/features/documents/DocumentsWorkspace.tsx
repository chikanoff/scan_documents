import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, message } from "antd";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  FolderOpenOutlined,
  SyncOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { api } from "../../shared/api/client";
import type {
  DocumentListItem,
  DocumentProgress,
  HealthOut,
} from "../../shared/api/types";
import { DocumentsList, type StatusFilter } from "./DocumentsList";
import { UploadZone } from "./UploadZone";
import { useAuth } from "../../shared/auth";
import { PageHeader } from "../../shared/ui/PageHeader";
import { StatCard } from "../../shared/ui/StatCard";

export function DocumentsWorkspace() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [health, setHealth] = useState<HealthOut | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");

  const loadDocs = useCallback(async () => {
    const docs = await api.listDocuments();
    setItems(docs);
  }, []);

  const loadHealth = useCallback(async () => {
    const healthOut = await api.health().catch(() => null);
    setHealth(healthOut);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        await Promise.all([loadDocs(), loadHealth()]);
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
  }, [loadDocs, loadHealth]);

  // Здоровье сервиса меняется редко — обновляем его отдельно и нечасто.
  useEffect(() => {
    const timer = window.setInterval(() => {
      loadHealth().catch(() => undefined);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [loadHealth]);

  const hasActive = items.some(
    (item) => item.status === "pending" || item.status === "processing",
  );

  const activeIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!hasActive) {
      activeIdsRef.current = null;
      return;
    }

    let alive = true;

    const mergeProgress = (progress: DocumentProgress[]) => {
      const byId = new Map(progress.map((item) => [item.id, item]));
      setItems((prev) =>
        prev.map((item) => {
          const next = byId.get(item.id);
          return next
            ? {
                ...item,
                status: next.status,
                progress: next.progress,
                duration_seconds: next.duration_seconds,
                document_type: next.document_type,
                engine: next.engine,
                ocr_engine: next.ocr_engine,
                json_engine: next.json_engine,
              }
            : item;
        }),
      );
    };

    let inFlight = false;

    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const progress = await api.listProgress();
        if (!alive) return;
        const nextIds = new Set(progress.map((item) => item.id));
        const prevIds = activeIdsRef.current;
        activeIdsRef.current = nextIds;

        if (prevIds === null) {
          mergeProgress(progress);
          return;
        }

        const changed =
          nextIds.size !== prevIds.size ||
          [...nextIds].some((id) => !prevIds.has(id));

        if (changed) {
          // Документ начал или закончил обработку — обновляем полный список.
          await loadDocs();
        } else {
          mergeProgress(progress);
        }
      } catch {
        /* следующий тик попробует снова */
      } finally {
        inFlight = false;
      }
    };

    tick();
    const timer = window.setInterval(tick, 1500);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [hasActive, loadDocs]);

  const onUpload = async (files: File[]) => {
    try {
      setUploading(true);
      await api.uploadDocuments(files);
      message.success(`Загружено файлов: ${files.length}`);
      await loadDocs();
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
        await loadDocs();
      } catch (error) {
        message.error(
          error instanceof Error ? error.message : "Не удалось удалить",
        );
      } finally {
        setDeletingId(null);
      }
    },
    [loadDocs],
  );

  const onBulkDelete = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      setBulkDeleting(true);
      let failed = 0;
      try {
        for (const id of ids) {
          try {
            await api.deleteDocument(id);
          } catch {
            failed += 1;
          }
        }
        if (failed === 0) {
          message.success(`Удалено документов: ${ids.length}`);
        } else if (failed === ids.length) {
          message.error("Не удалось удалить документы");
        } else {
          message.warning(
            `Удалено: ${ids.length - failed}, не удалось: ${failed}`,
          );
        }
        await loadDocs();
      } finally {
        setBulkDeleting(false);
      }
    },
    [loadDocs],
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
        actions={
          counts.review > 0 ? (
            <Button
              type="primary"
              size="large"
              icon={<CheckCircleOutlined />}
              onClick={() => navigate("/review")}
            >
              Начать проверку ({counts.review})
            </Button>
          ) : undefined
        }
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
        bulkDeleting={bulkDeleting}
        exporting={exporting}
        showOwner={user?.role === "admin"}
        status={status}
        onDelete={onDelete}
        onBulkDelete={onBulkDelete}
        onDownloadJson={onDownloadJson}
      />
    </div>
  );
}
