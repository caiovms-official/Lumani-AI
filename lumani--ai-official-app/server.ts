import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { MercadoPagoConfig, Preference, Payment } from "mercadopago";
import admin from "firebase-admin";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Global db reference that will be initialized inside startServer
let db: admin.firestore.Firestore;

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Initialize Firebase Admin lazily inside startServer
  if (!admin.apps.length) {
    admin.initializeApp({
      projectId: "gen-lang-client-0516380055"
    });
  }
  
  // Use config-based database ID
  const dbId = "ai-studio-98a756d4-2651-43af-9baf-e3de8f3f6fa5";
  try {
    // @ts-ignore - databaseId is accessible via settings or hidden prop in older versions, 
    // but in newer envs we might need to use the settings
    db = admin.firestore();
    try {
      db.settings({ databaseId: dbId });
    } catch (e) {
      console.log("Aviso: Não foi possível aplicar settings.databaseId, usando padrão.");
    }
    console.log(`Firestore inicializado. Projeto: gen-lang-client-0516380055, DB: ${dbId}`);
  } catch (err: any) {
    console.error("Erro ao inicializar Firestore Admin:", err.message);
  }

  app.use(express.json());

  // API Route for Mercado Pago
  app.post("/api/payments/create-preference", async (req, res) => {
    try {
      const { userId, email } = req.body;
      
      const allKeys = Object.keys(process.env);
      
      // 1. Tentar ler de diversas variações de nomes no ambiente (Secrets)
      let token = process.env.MERCADO_PAGO_ACCESS_TOKEN || 
                  process.env.VITE_MERCADO_PAGO_ACCESS_TOKEN ||
                  process.env.MP_ACCESS_TOKEN ||
                  process.env.MERCADOPAGO_ACCESS_TOKEN ||
                  process.env.ACCESS_TOKEN;
      
      // 2. SCANNER GLOBAL: Busca por qualquer valor que comece com APP_USR-
      if (!token || token.trim() === "") {
        const potentialKey = allKeys.find(key => {
          const val = process.env[key];
          return typeof val === "string" && (val.startsWith("APP_USR-") || val.startsWith("TEST-"));
        });
        
        if (potentialKey) {
          token = process.env[potentialKey];
          console.log(`Token identificado automaticamente na chave: ${potentialKey}`);
        }
      }

      // 3. HARDCODED FALLBACK (Token fornecido pelo usuário)
      if (!token || token.trim() === "") {
        token = "APP_USR-8030546626554215-050217-b4618ec2ba91bec339376a3ca6dc9992-3321073255";
        console.log("Usando token de fallback fornecido pelo usuário.");
      }

      // 4. Tentar Firestore se ambiente falhar (com tratamento de erro de permissão)
      if (!token || token.trim() === "") {
        try {
          if (db) {
            const configDoc = await db.collection("configs").doc("payment").get();
            if (configDoc.exists) {
              token = configDoc.data()?.accessToken;
            }
          }
        } catch (fsError: any) {
          console.error("Erro de permissão ao buscar token no Firestore:", fsError.message);
        }
      }
      
      // Get base URL dynamically
      let appUrl = process.env.APP_URL;
      if (!appUrl) {
        const protocol = req.headers["x-forwarded-proto"] || "https";
        const host = req.headers["host"];
        appUrl = `${protocol}://${host}`;
      }
      appUrl = appUrl.replace(/\/$/, "");
      
      if (!token || token.trim() === "") {
        const mpKeys = allKeys.filter(k => {
          const uk = k.toUpperCase();
          return uk.includes("MERCADO") || uk.includes("MP") || uk.includes("TOKEN");
        });
        
        console.error("ERRO: Nenhum token de acesso encontrado.");
        return res.status(400).json({ 
          error: "Configuração pendente", 
          message: "O token do Mercado Pago não foi encontrado.",
          details: `Chaves detectadas no sistema: ${mpKeys.join(", ") || "Nenhuma"}.`,
          instruction: "Por favor, adicione uma variável chamada MERCADO_PAGO_ACCESS_TOKEN no menu Secrets (ícone de engrenagem) com o seu Access Token (começa com APP_USR-)."
        });
      }

      token = token.trim();
      console.log(`[MP] Criando preferência. Token detectado (parcial): ${token.substring(0, 15)}...`);
      const client = new MercadoPagoConfig({ accessToken: token });
      const preference = new Preference(client);

      const result = await preference.create({
        body: {
          items: [
            {
              id: "plan-pro-mensal",
              title: "Lumani AI - Plano Pro",
              quantity: 1,
              unit_price: 25.90,
              currency_id: "BRL"
            }
          ],
          payer: {
            email: email
          },
          back_urls: {
            success: `${appUrl}/`,
            failure: `${appUrl}/subscription`,
            pending: `${appUrl}/`
          },
          auto_return: "approved",
          notification_url: `${appUrl}/api/payment/webhook`,
          external_reference: userId
        }
      });

      res.json({ id: result.id, init_point: result.init_point || result.sandbox_init_point });
    } catch (error: any) {
      console.error("Error creating MP preference:", error);
      res.status(500).json({ 
        error: "Falha ao criar preferência de pagamento",
        details: error?.message || "Erro desconhecido"
      });
    }
  });

  // API Route for Subscription Cancellation
  app.post("/api/payments/cancel-subscription", async (req, res) => {
    try {
      const { userId } = req.body;
      
      // Update local database first
      await db.collection("users").doc(userId).update({
        isSubscribed: false,
        updatedAt: FieldValue.serverTimestamp()
      });
      
      console.log(`Cancelled subscription for user: ${userId}`);
      res.json({ success: true, message: "Subscription cancelled successfully" });
    } catch (error) {
      console.error("Error cancelling subscription:", error);
      res.status(500).json({ error: "Failed to cancel subscription" });
    }
  });

  // Webhook for Mercado Pago Notifications
  app.post("/api/payment/webhook", async (req, res) => {
    const { action, data, type } = req.body;
    
    console.log("Mercado Pago Webhook received:", { action, data, type });
    
    let token = process.env.MERCADO_PAGO_ACCESS_TOKEN || 
                process.env.VITE_MERCADO_PAGO_ACCESS_TOKEN ||
                process.env.MP_ACCESS_TOKEN ||
                process.env.MERCADOPAGO_ACCESS_TOKEN ||
                process.env.ACCESS_TOKEN;

    // Global Scanner also for Webhook
    if (!token || token.trim() === "") {
      const allKeys = Object.keys(process.env);
      const potentialKey = allKeys.find(key => {
        const val = process.env[key];
        return typeof val === "string" && (val.startsWith("APP_USR-") || val.startsWith("TEST-"));
      });
      if (potentialKey) {
        token = process.env[potentialKey];
        console.log(`Webhook: Token identificado automaticamente: ${potentialKey}`);
      }
    }

    // Hardcoded Fallback for Webhook
    if (!token || token.trim() === "") {
      token = "APP_USR-8030546626554215-050217-b4618ec2ba91bec339376a3ca6dc9992-3321073255";
    }

    if (!token || token.trim() === "") {
      try {
        if (db) {
          const configDoc = await db.collection("configs").doc("payment").get();
          if (configDoc.exists) {
            token = configDoc.data()?.accessToken;
          }
        }
      } catch (err: any) {
        console.error("Webhook: Erro ao buscar token no Firestore:", err.message);
      }
    }

    if (!token) {
      console.error("Missing Mercado Pago Access Token for webhook processing");
      return res.status(500).send("Configuration error");
    }

    token = token.trim();

    try {
      // If payment was created or updated
      if (type === "payment" || action === "payment.created" || action === "payment.updated") {
        const paymentId = data?.id || req.query.id;
        
        if (!paymentId) {
          return res.status(400).send("Missing payment ID");
        }

        const client = new MercadoPagoConfig({ accessToken: token });
        const payment = new Payment(client);
        
        const paymentDetails = await payment.get({ id: paymentId });
        const status = paymentDetails.status;
        const userId = paymentDetails.external_reference;

        console.log(`Payment ${paymentId} status: ${status} for user: ${userId}`);

        if (status === "approved" && userId) {
          const expirationDate = new Date();
          expirationDate.setDate(expirationDate.getDate() + 31); // 31 days of access

          await db.collection("users").doc(userId).set({
            isSubscribed: true,
            subscriptionExpiry: expirationDate.toISOString(),
            updatedAt: FieldValue.serverTimestamp()
          }, { merge: true });

          console.log(`Successfully activated subscription for user: ${userId}`);
        }
      }

      res.status(200).send("OK");
    } catch (error) {
      console.error("Error processing Mercado Pago webhook:", error);
      res.status(500).send("Internal processing error");
    }
  });

  // Basic health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Debug route to check configuration status (Safe, doesn't show full token)
  app.get("/api/debug/payment-config", async (req, res) => {
    const allKeys = Object.keys(process.env);
    const envToken = process.env.MERCADO_PAGO_ACCESS_TOKEN || process.env.VITE_MERCADO_PAGO_ACCESS_TOKEN;
    
    let dbToken = null;
    try {
      const configDoc = await db.collection("configs").doc("payment").get();
      if (configDoc.exists) {
        dbToken = configDoc.data()?.accessToken;
      }
    } catch (e) {}

    res.json({
      environment: {
        hasToken: !!envToken,
        tokenLength: envToken?.length || 0,
        keysFound: allKeys.filter(k => k.toUpperCase().includes("MERCADO") || k.toUpperCase().includes("MP_"))
      },
      database: {
        hasToken: !!dbToken,
        tokenLength: dbToken?.length || 0
      },
      currentConfig: {
        usingToken: !!(envToken || dbToken)
      }
    });
  });

  // Vite integration
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
