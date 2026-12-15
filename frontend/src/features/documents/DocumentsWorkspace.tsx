import { useCallback, useEffect, useState } from "react";
import { Alert, Space, Typography, message } from "antd";
import { api } from "../../shared/api/client";
import type { DocumentListItem, HealthOut } from "../../shared/api/types";
import { DocumentsList } from "./DocumentsList";
import { UploadZone } from "./UploadZone";
import { useAuth } from "../../shared/auth";

export function DocumentsWorkspace() {
  const { user } = useAuth();
  const [items, setItems] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthOut | null>(null);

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

  const onDelete = useCallback(async (id: string) => {
    try {
      setDeletingId(id);
      await api.deleteDocument(id);
      message.success("Документ удалён");
      await load();
    } catch (error) {
      message.error(error instanceof Error ? error.message : "Не удалось удалить");
    } finally {
      setDeletingId(null);
    }
  }, [load]);

  return (
    <Space direction="vertical" size={24} style={{ width: "100%" }}>
      <div>
        <Typography.Title level={2} style={{ marginBottom: 4 }}>
          Документы
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          Загрузите скан. Список ниже разделён по типу бланка, внутри типа его можно сузить по имени и статусу. Когда статус станет «Готово» или «Нужна проверка», откройте строку и сверьте числа с бланком.
        </Typography.Paragraph>
      </div>

      {health && !health.chandra.startsWith("ok") && (
        <Alert
          type="warning"
          showIcon
          message="Chandra сейчас недоступна"
          description={`Статус: ${health.chandra}. Если задан ключ OpenRouter, документы уйдут в запасной путь.`}
        />
      )}

      <UploadZone loading={uploading} onUpload={onUpload} />
      <DocumentsList
        items={items}
        loading={loading}
        deletingId={deletingId}
        showOwner={user?.role === "admin"}
        onDelete={onDelete}
      />
    </Space>
  );
}
