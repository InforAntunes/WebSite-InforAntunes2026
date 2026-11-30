import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react"

import { useTranslation } from "react-i18next"

import { Link } from "react-router-dom"

import { deliver, SpamTrap } from "./LeadDelivery"

import TurnstileCaptcha from "./TurnstileCaptcha"

import { EMAIL_PATTERN, NAME_PATTERN, isValidPhone } from "./leadValidation"

const languages = ["pt", "en", "es", "fr"] as const

type AssistantLanguage = typeof languages[number]
const assistantSolutions = [
  "software",
  "payments",
  "robotics",
  "timeTracking",
  "cybersecurityInfrastructure",
  "other",
] as const
type AssistantSolution = typeof assistantSolutions[number]

type AssistantLeadValues = {
  nome: string
  empresa: string
  email: string
  telefone: string
  solucao: AssistantSolution
  consent: boolean
}

type LeadStatus = "idle" | "sending" | "success" | "error"

type ChatMessage = {
  role: "user" | "model"

  text: string

  automatic?: boolean
}

const initialLeadValues: AssistantLeadValues = {
  nome: "",
  empresa: "",
  email: "",
  telefone: "",
  solucao: "other",
  consent: false,
}

const MAX_MESSAGE_LENGTH = 1500

const MAX_HISTORY_MESSAGES = 5

type AutomaticFaq =
  | "location"
  | "contact"
  | "hours"
  | "solutions"
  | "quote"
  | "support"
  | "coverage"

function getAutomaticFaq(text: string): AutomaticFaq | null {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")

  if (
    !/\b(sistema ponto|assiduidade|relogio de ponto|turnos?|presencas?)\b/.test(
      normalized,
    ) &&
    /\b(horario|horarios|horas de atendimento|a que horas|que horas abrem|que horas fecham|quando abrem|quando fecham|estao abertos|estao abertas|opening hours|business hours|what time do you open|what time do you close|horario de apertura|horario de atencion|a que hora abren|a que hora cierran|horaires|heures d ouverture|a quelle heure ouvrez|a quelle heure fermez)\b/.test(
      normalized,
    )
  )
    return "hours"

  if (
    /\b(onde fica|onde ficam|onde estao|morada|endereco|localizacao|como chegar|sede|where are you|where is your office|address|location|how do i get there|donde esta|donde estan|direccion|ubicacion|como llegar|ou etes vous|adresse|localisation|comment venir)\b/.test(
      normalized,
    )
  )
    return "location"

  if (
    /\b(suporte remoto|assistencia tecnica|suporte tecnico|aceder ao suporte|acesso remoto|remote support|technical support|remote assistance|soporte remoto|asistencia tecnica|assistance a distance|support a distance|support technique|assistance technique)\b/.test(
      normalized,
    )
  )
    return "support"

  if (
    /\b(orcamento|cotacao|quanto custa|qual o preco|quais os precos|pedir demonstracao|marcar demonstracao|quote|quotation|pricing|price|how much|request a demo|presupuesto|cotizacion|cuanto cuesta|precio|demostracion|devis|tarif|prix|combien|demonstration)\b/.test(
      normalized,
    )
  )
    return "quote"

  if (
    /\b(que solucoes|quais solucoes|o que oferecem|que servicos|quais servicos|o que fazem|what solutions|what services|what do you offer|que soluciones|que servicios|que ofrecen|quelles solutions|quels services|que proposez vous)\b/.test(
      normalized,
    )
  )
    return "solutions"

  if (
    /\b(telefone|numero de telefone|email|e mail|contact\w*|como posso ligar|como falar com|phone|telephone|call you|contact details|contact information|correo electronico|telefono|coordonnees|adresse e mail)\b/.test(
      normalized,
    )
  )
    return "contact"

  if (
    /\b(fora da lourinha|em todo portugal|todo o pais|todo portugal|area de atendimento|zona de atendimento|trabalham em portugal|across portugal|nationwide|outside lourinha|en toda portugal|en todo el pais|fuera de lourinha|dans tout le portugal|partout au portugal|hors de lourinha)\b/.test(
      normalized,
    )
  )
    return "coverage"

  return null
}

function isAssistantSolution(value: string): value is AssistantSolution {
  return assistantSolutions.some((solution) => solution === value)
}

function inferSolution(messages: ChatMessage[]): AssistantSolution {
  const text = messages
    .filter((message) => message.role === "user")
    .map((message) => message.text)
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

  if (/(cashlogy|pagamento|payment|dinheiro|moedas|troco)/.test(text))
    return "payments"
  if (/(robo|robot|pudu|robotica)/.test(text)) return "robotics"
  if (/(assiduidade|sistema ponto|horario|attendance|time tracking)/.test(text))
    return "timeTracking"
  if (
    /(ciberseguranca|cybersecurity|infraestrutura|firewall|servidor|backup)/.test(
      text,
    )
  )
    return "cybersecurityInfrastructure"
  if (
    /(software|winrest|zone soft|zonesoft|eticadata|faturacao|restauracao|pos|gestao)/.test(
      text,
    )
  )
    return "software"

  return "other"
}

function getLanguage(value: string): AssistantLanguage {
  const language = value.split("-")[0]

  return languages.find((supported) => supported === language) || "pt"
}

export default function SiteAssistant() {
  const { t, i18n } = useTranslation("common")

  const [isOpen, setIsOpen] = useState(false)

  const [isLeadFormOpen, setIsLeadFormOpen] = useState(false)

  const [messages, setMessages] = useState<ChatMessage[]>([])

  const [showFaqSuggestions, setShowFaqSuggestions] = useState(false)

  const [input, setInput] = useState("")

  const [isSending, setIsSending] = useState(false)

  const [error, setError] = useState("")

  const [leadValues, setLeadValues] =
    useState<AssistantLeadValues>(initialLeadValues)

  const [leadStatus, setLeadStatus] = useState<LeadStatus>("idle")

  const [leadError, setLeadError] = useState("")

  const [captchaToken, setCaptchaToken] = useState("")

  const [captchaResetKey, setCaptchaResetKey] = useState(0)

  const leadStartedAt = useRef(Date.now())

  const toggleRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)

  const language = getLanguage(i18n.resolvedLanguage || i18n.language)

  const suggestions = t("assistant.suggestions", {
    returnObjects: true,
  }) as string[]

  useEffect(() => {
    if (isOpen) inputRef.current?.focus()
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false)

        toggleRef.current?.focus()
      }
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen])

  useEffect(() => {
    messagesRef.current?.scrollTo({
      top: messagesRef.current.scrollHeight,
      behavior: "smooth",
    })
  }, [messages, isSending, isOpen, showFaqSuggestions])

  async function sendMessage(text: string) {
    const content = text.trim()

    if (!content || content.length > MAX_MESSAGE_LENGTH || isSending) return

    setShowFaqSuggestions(false)

    const previousMessages = messages

    const nextMessages = [
      ...previousMessages,
      { role: "user" as const, text: content },
    ]

    const automaticFaq = getAutomaticFaq(content)

    if (automaticFaq) {
      const answer = t(`assistant.faqAnswers.${automaticFaq}`, {
        address: t("footer.address"),
        phone: t("footer.phone"),
        email: t("footer.email"),
        hours: t("footer.hours"),
      })

      setMessages([
        ...previousMessages,
        { role: "user", text: content, automatic: true },
        { role: "model", text: answer, automatic: true },
      ])
      setInput("")
      setError("")
      inputRef.current?.focus()
      return
    }

    const history = nextMessages
      .filter((message) => !message.automatic)
      .slice(-MAX_HISTORY_MESSAGES)
      .map(({ role, text }) => ({ role, text }))

    setMessages(nextMessages)

    setInput("")

    setError("")

    setIsSending(true)

    try {
      const response = await fetch("/api/chat", {
        method: "POST",

        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({ language, messages: history }),

        signal: AbortSignal.timeout(25_000),
      })

      if (!response.ok) throw new Error("Chat request failed")

      const result = (await response.json()) as { answer?: unknown }

      if (typeof result.answer !== "string" || !result.answer.trim()) {
        throw new Error("Invalid chat response")
      }

      const answer = result.answer.trim()

      setMessages((current) => [
        ...current,

        { role: "model", text: answer },
      ])
    } catch {
      setMessages(previousMessages)

      setInput(content)

      setError(t("assistant.error"))
    } finally {
      setIsSending(false)

      inputRef.current?.focus()
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    void sendMessage(input)
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()

      void sendMessage(input)
    }
  }

  function openLeadForm() {
    leadStartedAt.current = Date.now()
    setLeadValues({
      ...initialLeadValues,
      solucao: inferSolution(messages),
    })
    setLeadStatus("idle")
    setLeadError("")
    setCaptchaToken("")
    setCaptchaResetKey((current) => current + 1)
    setIsLeadFormOpen(true)
  }

  function closeLeadForm() {
    setIsLeadFormOpen(false)
    setLeadError("")
  }

  async function handleLeadSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!NAME_PATTERN.test(leadValues.nome.trim())) {
      setLeadStatus("error")
      setLeadError(t("assistant.lead.invalidName"))
      return
    }

    if (!EMAIL_PATTERN.test(leadValues.email.trim())) {
      setLeadStatus("error")
      setLeadError(t("assistant.lead.invalidEmail"))
      return
    }

    if (
      leadValues.telefone.trim() &&
      !isValidPhone(leadValues.telefone.trim())
    ) {
      setLeadStatus("error")
      setLeadError(t("assistant.lead.invalidPhone"))
      return
    }

    if (!leadValues.consent) {
      setLeadStatus("error")
      setLeadError(t("assistant.lead.consentRequired"))
      return
    }

    if (!captchaToken) {
      setLeadStatus("error")
      setLeadError(t("assistant.lead.captchaRequired"))
      return
    }

    const solutionLabels: Record<AssistantSolution, string> = {
      software: t("assistant.lead.solutions.software"),
      payments: t("assistant.lead.solutions.payments"),
      robotics: t("assistant.lead.solutions.robotics"),
      timeTracking: t("assistant.lead.solutions.timeTracking"),
      cybersecurityInfrastructure: t(
        "assistant.lead.solutions.cybersecurityInfrastructure",
      ),
      other: t("assistant.lead.solutions.other"),
    }

    const form = event.currentTarget
    setLeadStatus("sending")
    setLeadError("")

    try {
      await deliver(
        "assistant",
        {
          ...leadValues,
          nome: leadValues.nome.trim(),
          empresa: leadValues.empresa.trim(),
          email: leadValues.email.trim(),
          telefone: leadValues.telefone.trim(),
          solucao: solutionLabels[leadValues.solucao],
        },
        leadStartedAt.current,
        form,
      )
      setLeadStatus("success")
    } catch {
      setLeadStatus("error")
      setLeadError(t("assistant.lead.error"))
      setCaptchaToken("")
      setCaptchaResetKey((current) => current + 1)
    }
  }

  function startNewConversation() {
    setMessages([])

    setShowFaqSuggestions(false)

    setInput("")

    setError("")

    setIsLeadFormOpen(false)

    setLeadValues(initialLeadValues)

    setLeadStatus("idle")

    setLeadError("")

    inputRef.current?.focus()
  }

  return (
    <div className="site-assistant">
      {isOpen && (
        <section
          id="site-assistant-panel"
          className="site-assistant-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="site-assistant-title"
        >
          <header className="site-assistant-header">
            <div className="site-assistant-brand">
              <span className="site-assistant-avatar" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path
                    d="M7 9.5h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2Z"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M12 9V6m-2 0h4M8.5 13h.01M15.5 13h.01M9 16h6"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <div>
                <h2 id="site-assistant-title">{t("assistant.title")}</h2>
                <span>{t("assistant.subtitle")}</span>
              </div>
            </div>
            <div className="site-assistant-header-actions">
              <button
                type="button"
                className="site-assistant-icon-button"
                aria-label={t("assistant.newConversation")}
                title={t("assistant.newConversation")}
                onClick={startNewConversation}
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 5v5h5M5.5 15a7 7 0 1 0 .3-6.2L4 10"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <button
                type="button"
                className="site-assistant-icon-button"
                aria-label={t("assistant.close")}
                onClick={() => {
                  setIsOpen(false)

                  toggleRef.current?.focus()
                }}
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="m6 6 12 12M18 6 6 18"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          </header>

          <div
            ref={messagesRef}
            className="site-assistant-messages"
            aria-live="polite"
            aria-busy={isSending || leadStatus === "sending"}
          >
            {isLeadFormOpen ? (
              leadStatus === "success" ? (
                <div className="site-assistant-lead-success" role="status">
                  <div
                    className="site-assistant-lead-success-icon"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" fill="none">
                      <path
                        d="m5 12 4.5 4.5L19 7"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                  <h3>{t("assistant.lead.successTitle")}</h3>
                  <p>{t("assistant.lead.success")}</p>
                </div>
              ) : (
                <form
                  className="site-assistant-lead-form"
                  onSubmit={handleLeadSubmit}
                  aria-busy={leadStatus === "sending"}
                >
                  <div>
                    <h3>{t("assistant.lead.title")}</h3>
                    <p>{t("assistant.lead.description")}</p>
                  </div>
                  <label>
                    {t("assistant.lead.name")}
                    <input
                      name="nome"
                      type="text"
                      autoComplete="name"
                      maxLength={100}
                      required
                      value={leadValues.nome}
                      onChange={(event) => {
                        setLeadValues((current) => ({
                          ...current,
                          nome: event.target.value,
                        }))
                        setLeadStatus("idle")
                        setLeadError("")
                      }}
                    />
                  </label>
                  <label>
                    {t("assistant.lead.company")}
                    <input
                      name="empresa"
                      type="text"
                      autoComplete="organization"
                      maxLength={250}
                      value={leadValues.empresa}
                      onChange={(event) => {
                        setLeadValues((current) => ({
                          ...current,
                          empresa: event.target.value,
                        }))
                        setLeadStatus("idle")
                        setLeadError("")
                      }}
                    />
                  </label>
                  <label>
                    {t("assistant.lead.email")}
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                      value={leadValues.email}
                      onChange={(event) => {
                        setLeadValues((current) => ({
                          ...current,
                          email: event.target.value,
                        }))
                        setLeadStatus("idle")
                        setLeadError("")
                      }}
                    />
                  </label>
                  <label>
                    {t("assistant.lead.phone")}
                    <input
                      name="telefone"
                      type="tel"
                      autoComplete="tel"
                      maxLength={25}
                      value={leadValues.telefone}
                      onChange={(event) => {
                        setLeadValues((current) => ({
                          ...current,
                          telefone: event.target.value,
                        }))
                        setLeadStatus("idle")
                        setLeadError("")
                      }}
                    />
                  </label>
                  <label>
                    {t("assistant.lead.solution")}
                    <select
                      name="solucao"
                      required
                      value={leadValues.solucao}
                      onChange={(event) => {
                        const solution = event.target.value
                        if (isAssistantSolution(solution)) {
                          setLeadValues((current) => ({
                            ...current,
                            solucao: solution,
                          }))
                          setLeadStatus("idle")
                          setLeadError("")
                        }
                      }}
                    >
                      <option value="software">
                        {t("assistant.lead.solutions.software")}
                      </option>
                      <option value="payments">
                        {t("assistant.lead.solutions.payments")}
                      </option>
                      <option value="robotics">
                        {t("assistant.lead.solutions.robotics")}
                      </option>
                      <option value="timeTracking">
                        {t("assistant.lead.solutions.timeTracking")}
                      </option>
                      <option value="cybersecurityInfrastructure">
                        {t(
                          "assistant.lead.solutions.cybersecurityInfrastructure",
                        )}
                      </option>
                      <option value="other">
                        {t("assistant.lead.solutions.other")}
                      </option>
                    </select>
                  </label>
                  <label className="site-assistant-lead-consent">
                    <input
                      name="consent"
                      type="checkbox"
                      required
                      checked={leadValues.consent}
                      onChange={(event) => {
                        setLeadValues((current) => ({
                          ...current,
                          consent: event.target.checked,
                        }))
                        setLeadStatus("idle")
                        setLeadError("")
                      }}
                    />
                    <span>
                      {t("assistant.lead.consentBefore")}{" "}
                      <Link to="/privacidade" onClick={() => setIsOpen(false)}>
                        {t("assistant.lead.privacyLink")}
                      </Link>{" "}
                      {t("assistant.lead.consentAfter")}
                    </span>
                  </label>
                  <SpamTrap />
                  <TurnstileCaptcha
                    onTokenChange={setCaptchaToken}
                    resetKey={captchaResetKey}
                  />
                  {leadError && (
                    <div className="site-assistant-error" role="alert">
                      {leadError}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="site-assistant-lead-submit"
                    disabled={
                      leadStatus === "sending" ||
                      !captchaToken ||
                      !leadValues.consent
                    }
                  >
                    {leadStatus === "sending"
                      ? t("assistant.lead.sending")
                      : t("assistant.lead.submit")}
                  </button>
                </form>
              )
            ) : messages.length === 0 ? (
              <div className="site-assistant-welcome">
                <div className="site-assistant-welcome-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4.1A2.5 2.5 0 0 1 5 13.5v-7Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M8.5 9h7M8.5 12h4"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <p>{t("assistant.welcome")}</p>
                <div className="site-assistant-suggestions">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void sendMessage(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="site-assistant-contact-cta"
                    onClick={openLeadForm}
                  >
                    {t("assistant.requestContact")}
                  </button>
                </div>
              </div>
            ) : (
              messages.map((message, index) => (
                <div
                  key={`${message.role}-${index}`}
                  className={`site-assistant-message site-assistant-message--${message.role}`}
                >
                  <div>{message.text}</div>
                </div>
              ))
            )}
            {isSending && (
              <div className="site-assistant-message site-assistant-message--model">
                <div className="site-assistant-typing" role="status">
                  <span />
                  <span />
                  <span />
                  <span className="site-assistant-sr-only">
                    {t("assistant.sending")}
                  </span>
                </div>
              </div>
            )}
            {!isLeadFormOpen && messages.length > 0 && (
              <div className="site-assistant-faq">
                <button
                  type="button"
                  className="site-assistant-faq-toggle"
                  aria-expanded={showFaqSuggestions}
                  aria-controls={
                    showFaqSuggestions ? "site-assistant-faq-list" : undefined
                  }
                  disabled={isSending}
                  onClick={() =>
                    setShowFaqSuggestions((isVisible) => !isVisible)
                  }
                >
                  {showFaqSuggestions
                    ? t("assistant.hideFaqs")
                    : t("assistant.showFaqs")}
                </button>
                {showFaqSuggestions && (
                  <div
                    id="site-assistant-faq-list"
                    className="site-assistant-suggestions"
                  >
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={isSending}
                        onClick={() => void sendMessage(suggestion)}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="site-assistant-lower">
            {isLeadFormOpen ? (
              <button
                type="button"
                className="site-assistant-lead-back"
                onClick={closeLeadForm}
              >
                {t("assistant.lead.back")}
              </button>
            ) : (
              <>
                {messages.length > 0 && (
                  <button
                    type="button"
                    className="site-assistant-contact-cta"
                    onClick={openLeadForm}
                  >
                    {t("assistant.requestContact")}
                  </button>
                )}
                {error && (
                  <div className="site-assistant-error" role="alert">
                    {error}
                  </div>
                )}
                <form className="site-assistant-form" onSubmit={handleSubmit}>
                  <label
                    className="site-assistant-sr-only"
                    htmlFor="site-assistant-input"
                  >
                    {t("assistant.inputLabel")}
                  </label>
                  <textarea
                    id="site-assistant-input"
                    ref={inputRef}
                    value={input}
                    onChange={(event) => {
                      setInput(event.target.value)

                      if (error) setError("")
                    }}
                    onKeyDown={handleInputKeyDown}
                    placeholder={t("assistant.placeholder")}
                    maxLength={MAX_MESSAGE_LENGTH}
                    rows={1}
                    disabled={isSending}
                  />
                  <button
                    type="submit"
                    className="site-assistant-send"
                    aria-label={t("assistant.send")}
                    disabled={isSending || !input.trim()}
                  >
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M5 12h13m-5-5 5 5-5 5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </form>
              </>
            )}
            <div className="site-assistant-footer">
              {!isLeadFormOpen && <span>{t("assistant.disclaimer")}</span>}
              <div className="site-assistant-footer-links">
                <Link to="/privacidade" onClick={() => setIsOpen(false)}>
                  {t("assistant.privacy")}
                </Link>
                <Link to="/contactos" onClick={() => setIsOpen(false)}>
                  {t("assistant.contact")}
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      <button
        ref={toggleRef}
        type="button"
        className={`site-assistant-toggle ${isOpen ? "is-open" : ""}`}
        aria-label={isOpen ? t("assistant.close") : t("assistant.open")}
        aria-expanded={isOpen}
        aria-controls="site-assistant-panel"
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="m6 6 12 12M18 6 6 18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M7 9.5h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2Z"
              stroke="currentColor"
              strokeWidth="1.7"
            />
            <path
              d="M12 9V6m-2 0h4M8.5 13h.01M15.5 13h.01M9 16h6"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        )}
      </button>
    </div>
  )
}
