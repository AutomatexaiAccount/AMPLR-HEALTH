<?php
header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);
    exit();
}

// Load .env variables (Check multiple locations due to Plesk open_basedir restrictions)
$possibleEnvFiles = [
    __DIR__ . '/../../.env',
    __DIR__ . '/../.env',
    __DIR__ . '/.env'
];

$clientId = '';
$clientSecret = '';

foreach ($possibleEnvFiles as $envFile) {
    if (file_exists($envFile)) {
        $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        foreach ($lines as $line) {
            $line = trim($line);
            if (strpos($line, '#') === 0 || empty($line)) continue;
            if (strpos($line, '=') !== false) {
                list($name, $value) = explode('=', $line, 2);
                if (trim($name) === 'CASHFREE_APP_ID') $clientId = trim($value);
                if (trim($name) === 'CASHFREE_SECRET_KEY') $clientSecret = trim($value);
            }
        }
        if (!empty($clientId) && !empty($clientSecret)) break;
    }
}

// Fallback to Production Credentials if .env is blocked by server open_basedir settings
if (empty($clientId)) {
    $clientId = '1067272895f577bc2e259b3bbd082727601';
}
if (empty($clientSecret)) {
    $clientSecret = 'cfsk_ma_prod_3763eb8c3971eef86f2b056157053e19_aaebfb55';
}

// Get the POST data
$input = json_decode(file_get_contents('php://input'), true);

if (!$input) {
    http_response_code(400);
    echo json_encode(["error" => "Invalid JSON payload"]);
    exit();
}

$order_id = "ORDER_" . time() . "_" . rand(1000, 9999);
$cleanPhone = preg_replace('/[^0-9]/', '', $input['customer_phone'] ?? '');
$cleanPhone = strlen($cleanPhone) >= 10 ? substr($cleanPhone, -10) : '9999999999';

$data = [
    "order_id" => $order_id,
    "order_amount" => round(floatval($input['order_amount'] ?? 0), 2),
    "order_currency" => "INR",
    "customer_details" => [
        "customer_id" => isset($input['customer_id']) ? substr(preg_replace('/[^a-zA-Z0-9_]/', '_', $input['customer_id']), 0, 50) : "CUST_" . time(),
        "customer_name" => $input['customer_name'] ?? "Customer",
        "customer_email" => $input['customer_email'] ?? "test@example.com",
        "customer_phone" => $cleanPhone
    ],
    "order_meta" => [
        "return_url" => (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? "https" : "http") . "://$_SERVER[HTTP_HOST]/" . ($input['return_path'] ?? '') . "?order_id={order_id}"
    ]
];

$ch = curl_init('https://api.cashfree.com/pg/orders');
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Content-Type: application/json',
    'x-api-version: 2023-08-01',
    'x-client-id: ' . $clientId,
    'x-client-secret: ' . $clientSecret
]);

$response = curl_exec($ch);
$curlErr = curl_error($ch);
$httpcode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($response === false || $httpcode === 0) {
    http_response_code(502);
    echo json_encode(["error" => "Unable to reach Cashfree API", "details" => $curlErr]);
    exit();
}

http_response_code($httpcode);
echo $response;
?>
