// Loaded before the application, including when a test starts a child server.
if (process.env.APP_ENV && process.env.APP_ENV !== "test")
  throw new Error("Retirez APP_ENV pour lancer les tests isolés.");
if (process.env.NODE_ENV === "production")
  throw new Error(
    "Les tests ne doivent pas être lancés dans un processus de production.",
  );
if (process.env.DATABASE_URL)
  throw new Error(
    "Retirez DATABASE_URL ; les tests utilisent uniquement TEST_DATABASE_URL.",
  );
process.env.APP_ENV = "test";
process.env.NODE_ENV = "test";
process.env.PAYMENT_MODE = "simulation";
process.env.EMAIL_DELIVERY_MODE = "disabled";
process.env.BREVO_API_KEY = "";
process.env.BREVO_SENDER_EMAIL = "";
