import dotenv from "dotenv";
import Joi from "joi";

dotenv.config();

const envVarsSchema = Joi.object()
  .keys({
    NODE_ENV: Joi.string()
      .valid("production", "development", "test")
      .required(),
    PORT: Joi.number().default(3001),
    BACKEND_URL: Joi.string().required().description("Backend base URL"),
    FRONTEND_URL: Joi.string().required().description("Frontend base URL"),

    // Security
    JWT_SECRET: Joi.string().required().description("JWT Secret Key"),
    JWT_EXPIRES_IN: Joi.string()
      .default("24h")
      .description("JWT expiration time"),

    // Stripe
    STRIPE_SECRET_KEY: Joi.string().required().description("Stripe Secret Key"),
    STRIPE_WEBHOOK_SECRET: Joi.string()
      .required()
      .description("Stripe webhook secret"),

    // Email
    EMAIL_HOST: Joi.string().description("Email SMTP host"),
    EMAIL_PORT: Joi.number().description("Email SMTP port"),
    EMAIL_USER: Joi.string().description("Email username"),
    EMAIL_PASS: Joi.string().description("Email password"),

    // OAuth
    GOOGLE_CLIENT_ID: Joi.string().required().description("Google Client ID"),
    GOOGLE_CLIENT_SECRET: Joi.string()
      .required()
      .description("Google Client Secret"),
    FACEBOOK_APP_ID: Joi.string().required().description("Facebook App ID"),
    FACEBOOK_APP_SECRET: Joi.string()
      .required()
      .description("Facebook App Secret"),

    // Local AI assistant
    OLLAMA_BASE_URL: Joi.string()
      .uri()
      .default("http://127.0.0.1:11434")
      .description("Local Ollama server URL"),
    OLLAMA_MODEL: Joi.string()
      .default("llama3.2:1b")
      .description("Ollama model"),
    CHATBOT_REQUEST_TIMEOUT_MS: Joi.number()
      .integer()
      .positive()
      .default(120_000),
    CHATBOT_NUM_PREDICT: Joi.number()
      .integer()
      .positive()
      .default(320),
    CHATBOT_MAX_HISTORY: Joi.number().integer().positive().default(40),
    CHATBOT_MAX_HISTORY_CONTENT_LENGTH: Joi.number()
      .integer()
      .positive()
      .default(12_000),
    CHATBOT_MAX_MESSAGE_LENGTH: Joi.number()
      .integer()
      .positive()
      .default(4000),
    CHATBOT_MAX_CONCURRENT: Joi.number()
      .integer()
      .positive()
      .default(1),
    CHATBOT_RATE_LIMIT_WINDOW_MS: Joi.number()
      .integer()
      .positive()
      .default(60_000),
    CHATBOT_RATE_LIMIT_MAX: Joi.number()
      .integer()
      .positive()
      .default(10),

    // Shipping & Currency
    USD_TO_VND_RATE: Joi.number()
      .positive()
      .default(25_000)
      .description("VND conversion rate used to display simulated shipping fees"),
    SHIPPING_PROVIDER: Joi.string()
      .valid("local", "ghn")
      .default("local")
      .description("Shipping provider used for checkout quotes"),
    GHN_API_URL: Joi.string()
      .uri()
      .default("https://dev-online-gateway.ghn.vn/shiip/public-api")
      .description("GHN API base URL"),
    GHN_API_TOKEN: Joi.string()
      .when("SHIPPING_PROVIDER", {
        is: "ghn",
        then: Joi.string().min(1).required(),
        otherwise: Joi.string().allow("").optional(),
      }),
    GHN_SHOP_ID: Joi.string()
      .when("SHIPPING_PROVIDER", {
        is: "ghn",
        then: Joi.string().min(1).required(),
        otherwise: Joi.string().allow("").optional(),
      }),
    GHN_FROM_WARD_CODE: Joi.string().allow("").optional(),
    GHN_FROM_ADDRESS: Joi.string().allow("").optional(),
    GHN_FROM_WARD_ID_V2: Joi.number()
      .integer()
      .positive()
      .empty("")
      .default(Joi.ref("GHN_FROM_WARD_CODE"))
      .when("SHIPPING_PROVIDER", {
        is: "ghn",
        then: Joi.number().integer().positive().required(),
      }),
    GHN_FROM_ADDRESS_V2: Joi.string()
      .default(Joi.ref("GHN_FROM_ADDRESS"))
      .when("SHIPPING_PROVIDER", {
        is: "ghn",
        then: Joi.string().min(1).required(),
        otherwise: Joi.string().allow("").optional(),
      }),
    GHN_ENVIRONMENT: Joi.string()
      .valid("development", "production")
      .default("development"),
    GHN_DEFAULT_WEIGHT_GRAMS: Joi.number()
      .integer()
      .positive()
      .default(500),
    GHN_DEFAULT_LENGTH_CM: Joi.number().integer().positive().default(20),
    GHN_DEFAULT_WIDTH_CM: Joi.number().integer().positive().default(15),
    GHN_DEFAULT_HEIGHT_CM: Joi.number().integer().positive().default(10),
  })
  .unknown();

const { value: envVars, error } = envVarsSchema
  .prefs({ errors: { label: "key" } })
  .validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

export default envVars;
