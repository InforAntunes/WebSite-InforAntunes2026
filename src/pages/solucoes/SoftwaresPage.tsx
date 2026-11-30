import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { deliver, SpamTrap } from "../../components/LeadDelivery";
import TurnstileCaptcha from "../../components/TurnstileCaptcha";
import {
  EMAIL_PATTERN,
  NAME_PATTERN,
  isValidPhone,
} from "../../components/leadValidation";

function useInView(threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setInView(true);
      },
      { threshold },
    );
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, inView };
}

function FadeIn({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  delay?: number;
}) {
  const { ref, inView } = useInView();
  return (
    <div
      ref={ref}
      style={{
        opacity: inView ? 1 : 0,
        transform: inView ? "translateY(0)" : "translateY(24px)",
        transition: `opacity 0.6s ease ${delay}ms, transform 0.6s ease ${delay}ms`,
      }}>
      {children}
    </div>
  );
}

const productImages = [
  "https://img.magnific.com/fotos-premium/barista-africano-atraente-sorridente-em-pe-atras-do-balcao-de-uma-cafeteria_171337-98597.jpg?semt=ais_hybrid&w=740&q=80",
  "https://img.magnific.com/fotos-gratis/trabalhador-de-supermercado-medindo-e-vendendo-carne-para-o-cliente_342744-1074.jpg?semt=ais_hybrid&w=740&q=80",
  "https://img.magnific.com/fotos-gratis/barista-feminina-com-tablet-fazendo-encomenda-em-uma-cafeteria_1303-31247.jpg?t=st=1790616663~exp=1790620263~hmac=0374af07ccbddc3e6f083e6f658c9dbdf8b94dc71f93f2cfb54f4f4dc0cdfc77&w=2000 2000w",
];
const productPaths = [
  "/solucoes/softwares/winrest",
  "/solucoes/softwares/xd",
  "/solucoes/softwares/zonesoft",
];
const productColors = ["#005FA8", "#073B63", "#005FA8", "#073B63"];

type SoftwareContactForm = {
  nome: string;
  empresa: string;
  email: string;
  telefone: string;
  mensagem: string;
};

type SoftwareContactErrors = Partial<Record<keyof SoftwareContactForm, string>>;

export default function SoftwaresPage() {
  const { t } = useTranslation("solutions");
  const { t: tc } = useTranslation("common");
  const { t: tContact } = useTranslation("contact");
  const [contactForm, setContactForm] = useState<SoftwareContactForm>({
    nome: "",
    empresa: "",
    email: "",
    telefone: "",
    mensagem: "",
  });
  const [contactErrors, setContactErrors] = useState<SoftwareContactErrors>({});
  const [contactStatus, setContactStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const started = useRef(Date.now());

  const products = t("software.products", { returnObjects: true }) as Array<{
    cat: string;
    name: string;
    desc: string;
    tags: string[];
  }>;

  const validateContactForm = () => {
    const errors: SoftwareContactErrors = {};
    if (!contactForm.nome.trim()) {
      errors.nome = tContact("form.errors.nameRequired");
    } else if (!NAME_PATTERN.test(contactForm.nome.trim())) {
      errors.nome = tContact("form.errors.nameInvalid");
    }
    if (
      !contactForm.email.trim() ||
      !EMAIL_PATTERN.test(contactForm.email.trim())
    ) {
      errors.email = tContact("form.errors.emailInvalid");
    }
    if (
      contactForm.telefone.trim() &&
      !isValidPhone(contactForm.telefone.trim())
    ) {
      errors.telefone = tContact("form.errors.phoneInvalid");
    }
    if (!contactForm.mensagem.trim()) {
      errors.mensagem = tContact("form.errors.messageRequired");
    }
    return errors;
  };

  const handleContactSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors = validateContactForm();
    if (Object.keys(errors).length > 0) {
      setContactErrors(errors);
      return;
    }
    if (!captchaToken) return;

    setContactErrors({});
    setContactStatus("loading");
    try {
      await deliver(
        "software",
        contactForm,
        started.current,
        event.currentTarget,
      );
      setContactStatus("success");
    } catch {
      setCaptchaResetKey((current) => current + 1);
      setContactStatus("error");
    }
  };

  return (
    <div>
      <section
        style={{
          background: "linear-gradient(135deg, #073B63 0%, #005FA8 100%)",
          padding: "160px 0 100px",
          position: "relative",
          overflow: "hidden",
        }}>
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {Array.from({ length: 5 }).map((_, row) =>
            Array.from({ length: 8 }).map((_, col) => (
              <div
                key={`${row}-${col}`}
                style={{
                  position: "absolute",
                  top: `${15 + row * 18}%`,
                  left: `${4 + col * 13}%`,
                  width: "2px",
                  height: "2px",
                  borderRadius: "50%",
                  background: "rgba(255,255,255,0.1)",
                }}
              />
            )),
          )}
        </div>
        <div
          style={{
            maxWidth: "1320px",
            margin: "0 auto",
            padding: "0 32px",
            position: "relative",
          }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "48px",
            }}>
            <Link
              to="/"
              style={{
                fontSize: "12px",
                color: "rgba(255,255,255,0.5)",
                textDecoration: "none",
              }}>
              {tc("breadcrumb.home")}
            </Link>
            <span style={{ color: "rgba(255,255,255,0.3)", fontSize: "12px" }}>
              /
            </span>
            <Link
              to="/solucoes"
              style={{
                fontSize: "12px",
                color: "rgba(255,255,255,0.5)",
                textDecoration: "none",
              }}>
              {tc("breadcrumb.solutions")}
            </Link>
            <span style={{ color: "rgba(255,255,255,0.3)", fontSize: "12px" }}>
              /
            </span>
            <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.8)" }}>
              {tc("breadcrumb.software")}
            </span>
          </div>
          <div style={{ maxWidth: "760px" }}>
            <h1
              style={{
                fontSize: "clamp(36px, 4.5vw, 60px)",
                fontWeight: 800,
                letterSpacing: "-2px",
                lineHeight: 1.08,
                color: "#FFFFFF",
                marginBottom: "20px",
              }}>
              {t("software.hero.title")}
            </h1>
            {(["desc", "desc2", "desc3"] as const).map((key) => (
              <p
                key={key}
                style={{
                  fontSize: "17px",
                  lineHeight: 1.7,
                  color: "rgba(255,255,255,0.75)",
                  margin: "0 0 12px",
                }}>
                {t(`software.hero.${key}`)}
              </p>
            ))}
          </div>
        </div>
      </section>

      {/*
      <section style={{ background: "#FFFFFF", padding: "80px 0 120px" }}>
        <div
          style={{ maxWidth: "1320px", margin: "0 auto", padding: "0 32px" }}>
          <div
            style={{ display: "flex", flexDirection: "column", gap: "48px" }}>
            {products.map((prod, i) => (
              <FadeIn key={i} delay={i * 80}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "64px",
                    alignItems: "center",
                    direction: i % 2 === 0 ? "ltr" : "rtl",
                  }}>
                  <div style={{ direction: "ltr" }}>
                    <div
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        letterSpacing: "1.5px",
                        color: productColors[i],
                        textTransform: "uppercase",
                        marginBottom: "12px",
                      }}>
                      {prod.cat}
                    </div>
                    <h2
                      style={{
                        fontSize: "clamp(28px, 3vw, 44px)",
                        fontWeight: 800,
                        letterSpacing: "-1px",
                        color: "#20252B",
                        marginBottom: "16px",
                        lineHeight: 1.1,
                      }}>
                      {prod.name}
                    </h2>
                    <p
                      style={{
                        fontSize: "16px",
                        lineHeight: 1.75,
                        color: "#66717D",
                        marginBottom: "24px",
                      }}>
                      {prod.desc}
                    </p>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "8px",
                        marginBottom: "28px",
                      }}>
                      {prod.tags.map((tag, j) => (
                        <div
                          key={j}
                          style={{
                            padding: "5px 12px",
                            borderRadius: "6px",
                            background:
                              productColors[i] === "#005FA8"
                                ? "#EEF6FF"
                                : "#EEF1F4",
                            color: productColors[i],
                            fontSize: "12px",
                            fontWeight: 700,
                          }}>
                          {tag}
                        </div>
                      ))}
                    </div>
                    <Link
                      to={productPaths[i]}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "12px 24px",
                        background: productColors[i],
                        color: "#FFFFFF",
                        borderRadius: "10px",
                        textDecoration: "none",
                        fontSize: "14px",
                        fontWeight: 700,
                        transition: "all 0.2s",
                        opacity: 0.95,
                      }}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLAnchorElement).style.opacity =
                          "1";
                        (e.currentTarget as HTMLAnchorElement).style.transform =
                          "translateY(-1px)";
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLAnchorElement).style.opacity =
                          "0.95";
                        (e.currentTarget as HTMLAnchorElement).style.transform =
                          "translateY(0)";
                      }}>
                      {t("software.ctaPrefix")} {prod.name} →
                    </Link>
                  </div>
                  <div
                    style={{
                      direction: "ltr",
                      borderRadius: "20px",
                      overflow: "hidden",
                      boxShadow: "0 16px 48px rgba(0,0,0,0.1)",
                      background: "#F5F7F9",
                    }}>
                    <img
                      src={productImages[i]}
                      alt={`${prod.name} — interface`}
                      style={{
                        width: "100%",
                        height: "340px",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  </div>
                </div>
                {i < products.length - 1 && (
                  <div
                    style={{
                      height: "1px",
                      background: "#EEF1F4",
                      marginTop: "48px",
                    }}
                  />
                )}
              </FadeIn>
            ))}
          </div>
        </div>
      </section>
      */}

      <section style={{ background: "#F5F7F9", padding: "88px 0" }}>
        <div
          style={{ maxWidth: "1320px", margin: "0 auto", padding: "0 32px" }}>
          <div
            style={{
              maxWidth: "760px",
              margin: "0 auto",
              marginBottom: "32px",
            }}>
            <h2
              style={{
                fontSize: "clamp(28px, 4vw, 40px)",
                fontWeight: 800,
                letterSpacing: "-1px",
                color: "#20252B",
                marginBottom: "12px",
              }}>
              {tContact("form.title")}
            </h2>
            <p style={{ fontSize: "16px", lineHeight: 1.7, color: "#66717D" }}>
              {tContact("form.subtitle")}
            </p>
          </div>

          <div
            style={{
              maxWidth: "760px",
              margin: "0 auto",
              padding: "clamp(24px, 5vw, 48px)",
              background: "#FFFFFF",
              borderRadius: "20px",
              boxShadow: "0 16px 48px rgba(0,0,0,0.08)",
            }}>
            {contactStatus === "success" ? (
              <div role="status" aria-live="polite">
                <h3
                  style={{
                    fontSize: "24px",
                    fontWeight: 800,
                    color: "#20252B",
                    marginBottom: "12px",
                  }}>
                  {tContact("form.success.title")}
                </h3>
                <p
                  style={{
                    fontSize: "15px",
                    lineHeight: 1.6,
                    color: "#66717D",
                  }}>
                  {tContact("form.success.desc")}
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleContactSubmit}
                noValidate
                aria-busy={contactStatus === "loading"}>
                {contactStatus === "error" && (
                  <p
                    role="alert"
                    style={{ color: "#C00000", marginBottom: "16px" }}>
                    {t("leadForms:common.errors.submit")}
                  </p>
                )}

                <div
                  className="software-contact-grid"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "16px",
                    marginBottom: "16px",
                  }}>
                  {(
                    [
                      {
                        name: "nome",
                        label: tContact("form.name"),
                        placeholder: tContact("form.namePlaceholder"),
                        type: "text",
                        required: true,
                      },
                      {
                        name: "empresa",
                        label: tContact("form.company"),
                        placeholder: tContact("form.companyPlaceholder"),
                        type: "text",
                        required: false,
                      },
                      {
                        name: "email",
                        label: tContact("form.email"),
                        placeholder: tContact("form.emailPlaceholder"),
                        type: "email",
                        required: true,
                      },
                      {
                        name: "telefone",
                        label: tContact("form.phone"),
                        placeholder: tContact("form.phonePlaceholder"),
                        type: "tel",
                        required: false,
                      },
                    ] as const
                  ).map((field) => (
                    <div key={field.name}>
                      <label
                        htmlFor={`software-contact-${field.name}`}
                        style={{
                          display: "block",
                          fontSize: "12px",
                          fontWeight: 700,
                          color: "#20252B",
                          marginBottom: "6px",
                        }}>
                        {field.label}
                      </label>
                      <input
                        id={`software-contact-${field.name}`}
                        name={field.name}
                        type={field.type}
                        required={field.required}
                        autoComplete={
                          field.name === "nome"
                            ? "name"
                            : field.name === "empresa"
                              ? "organization"
                              : field.name === "email"
                                ? "email"
                                : "tel"
                        }
                        maxLength={field.name === "nome" ? 100 : 250}
                        value={contactForm[field.name]}
                        onChange={(event) => {
                          setContactForm((current) => ({
                            ...current,
                            [field.name]: event.target.value,
                          }));
                          setContactErrors((current) => ({
                            ...current,
                            [field.name]: undefined,
                          }));
                        }}
                        aria-invalid={Boolean(contactErrors[field.name])}
                        aria-describedby={
                          contactErrors[field.name]
                            ? `software-contact-${field.name}-error`
                            : undefined
                        }
                        placeholder={field.placeholder}
                        style={{
                          width: "100%",
                          padding: "14px 16px",
                          borderRadius: "10px",
                          border: `1.5px solid ${
                            contactErrors[field.name] ? "#C00000" : "#E2E8F0"
                          }`,
                          fontSize: "15px",
                          color: "#20252B",
                          outline: "none",
                          background: "#FFFFFF",
                          fontFamily: "Inter, sans-serif",
                        }}
                      />
                      {contactErrors[field.name] && (
                        <p
                          id={`software-contact-${field.name}-error`}
                          style={{
                            fontSize: "12px",
                            color: "#C00000",
                            marginTop: "4px",
                          }}>
                          {contactErrors[field.name]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div style={{ marginBottom: "24px" }}>
                  <label
                    htmlFor="software-contact-mensagem"
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#20252B",
                      marginBottom: "6px",
                    }}>
                    {tContact("form.message")}
                  </label>
                  <textarea
                    id="software-contact-mensagem"
                    name="mensagem"
                    required
                    maxLength={5000}
                    rows={5}
                    value={contactForm.mensagem}
                    onChange={(event) => {
                      setContactForm((current) => ({
                        ...current,
                        mensagem: event.target.value,
                      }));
                      setContactErrors((current) => ({
                        ...current,
                        mensagem: undefined,
                      }));
                    }}
                    aria-invalid={Boolean(contactErrors.mensagem)}
                    aria-describedby={
                      contactErrors.mensagem
                        ? "software-contact-mensagem-error"
                        : undefined
                    }
                    placeholder={tContact("form.messagePlaceholder")}
                    style={{
                      width: "100%",
                      minHeight: "120px",
                      padding: "14px 16px",
                      borderRadius: "10px",
                      border: `1.5px solid ${
                        contactErrors.mensagem ? "#C00000" : "#E2E8F0"
                      }`,
                      fontSize: "15px",
                      color: "#20252B",
                      outline: "none",
                      resize: "vertical",
                      background: "#FFFFFF",
                      fontFamily: "Inter, sans-serif",
                    }}
                  />
                  {contactErrors.mensagem && (
                    <p
                      id="software-contact-mensagem-error"
                      style={{
                        fontSize: "12px",
                        color: "#C00000",
                        marginTop: "4px",
                      }}>
                      {contactErrors.mensagem}
                    </p>
                  )}
                </div>
                <SpamTrap />
                <TurnstileCaptcha
                  onTokenChange={setCaptchaToken}
                  resetKey={captchaResetKey}
                />
                <button
                  type="submit"
                  disabled={contactStatus === "loading" || !captchaToken}
                  style={{
                    width: "100%",
                    padding: "15px",
                    background:
                      contactStatus === "loading" ? "#66717D" : "#C00000",
                    color: "#FFFFFF",
                    border: "none",
                    borderRadius: "10px",
                    fontSize: "15px",
                    fontWeight: 700,
                    cursor:
                      contactStatus === "loading" || !captchaToken
                        ? "not-allowed"
                        : "pointer",
                  }}>
                  {contactStatus === "loading"
                    ? tContact("form.sending")
                    : tContact("form.submit")}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      <style>{`
        @media (max-width: 900px) {
          .prod-grid { grid-template-columns: 1fr !important; direction: ltr !important; }
        }
        @media (max-width: 600px) {
          .software-contact-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
