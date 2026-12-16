import { useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Form, Input } from "antd";
import {
  CheckCircleOutlined,
  ExportOutlined,
  FileTextOutlined,
  ScanOutlined,
} from "@ant-design/icons";
import { useAuth } from "../shared/auth";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="login">
      <section className="login__aside">
        <div className="login__brand">
          <span className="login__brand-mark">
            <FileTextOutlined />
          </span>
          <span className="login__brand-text">
            <span className="login__brand-title">Оцифровка документов</span>
            <span className="login__brand-sub">
              Сканы → проверенные таблицы
            </span>
          </span>
        </div>

        <div className="login__pitch">
          <h1>Сканы становятся проверенными таблицами</h1>
          <p>
            Загрузите документы - сервис оцифрует их, определит тип документа и
            покажет, где нужна ваша проверка. В результате вы получите
            электронный вариант документа.
          </p>
          <ul className="login__features">
            <li className="login__feature">
              <span className="login__feature-icon">
                <ScanOutlined />
              </span>
              Распознавание документов
            </li>
            <li className="login__feature">
              <span className="login__feature-icon">
                <CheckCircleOutlined />
              </span>
              Автоматическая сверка сумм
            </li>
            <li className="login__feature">
              <span className="login__feature-icon">
                <ExportOutlined />
              </span>
              Экспорт в Excel и JSON
            </li>
          </ul>
        </div>

        <div className="login__foot">Оцифровка документов</div>
      </section>

      <section className="login__panel">
        <div className="login__card">
          <h2>Вход в систему</h2>
          <p className="login__card-sub">
            Введите логин и пароль, чтобы продолжить работу.
          </p>
          <Form
            layout="vertical"
            requiredMark={false}
            onFinish={async (values: {
              username: string;
              password: string;
            }) => {
              try {
                setSubmitting(true);
                setError(null);
                await login(values.username, values.password);
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : "Не удалось войти",
                );
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <Form.Item
              label="Логин"
              name="username"
              rules={[{ required: true, message: "Введите логин" }]}
            >
              <Input
                autoFocus
                autoComplete="username"
                size="large"
                placeholder="Ваш логин"
              />
            </Form.Item>
            <Form.Item
              label="Пароль"
              name="password"
              rules={[{ required: true, message: "Введите пароль" }]}
            >
              <Input.Password
                autoComplete="current-password"
                size="large"
                placeholder="Ваш пароль"
              />
            </Form.Item>
            {error && <div className="login__error">{error}</div>}
            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={submitting || loading}
            >
              Войти
            </Button>
          </Form>
          <div className="login__hint">Доступ выдаёт администратор</div>
        </div>
      </section>
    </div>
  );
}
