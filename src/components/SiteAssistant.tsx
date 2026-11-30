import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react"

import { useTranslation } from "react-i18next"

import { Link } from "react-router-dom"

const languages = ["pt", "en", "es", "fr"] as const

type AssistantLanguage = typeof languages[number]

type ChatMessage = {
  role: "user" | "model"

  text: string
}

const MAX_MESSAGE_LENGTH = 1500

const MAX_HISTORY_MESSAGES = 5

function getLanguage(value: string): AssistantLanguage {
  const language = value.split("-")[0]

  return languages.find((supported) => supported === language) || "pt"
}

export default function SiteAssistant() {
  const { t, i18n } = useTranslation("common")

  const [isOpen, setIsOpen] = useState(false)

  const [messages, setMessages] = useState<ChatMessage[]>([])

  const [input, setInput] = useState("")

  const [isSending, setIsSending] = useState(false)

  const [error, setError] = useState("")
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
  }, [messages, isSending, isOpen])

  async function sendMessage(text: string) {
    const content = text.trim()

    if (!content || content.length > MAX_MESSAGE_LENGTH || isSending) return

    const previousMessages = messages

    const nextMessages = [
      ...previousMessages,
      { role: "user" as const, text: content },
    ]

    const history = nextMessages.slice(-MAX_HISTORY_MESSAGES)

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

  function startNewConversation() {
    setMessages([])

    setInput("")

    setError("")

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
            aria-busy={isSending}
          >
            {messages.length === 0 ? (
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
          </div>

          <div className="site-assistant-lower">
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
            <div className="site-assistant-footer">
              <span>{t("assistant.disclaimer")}</span>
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
