import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      {
        name: 'cashfree-api',
        configureServer(server) {
          server.middlewares.use('/api/create-cashfree-order', async (req, res) => {
            if (req.method === 'POST') {
              let body = '';
              req.on('data', chunk => body += chunk);
              req.on('end', async () => {
                try {
                  const data = JSON.parse(body);
                  const fetchFn = globalThis.fetch;
                  
                  const response = await fetchFn('https://api.cashfree.com/pg/orders', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'x-api-version': '2023-08-01',
                      'x-client-id': env.CASHFREE_APP_ID,
                      'x-client-secret': env.CASHFREE_SECRET_KEY
                    },
                    body: JSON.stringify({
                      order_id: `ORDER_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                      order_amount: Number(Number(data.order_amount || 0).toFixed(2)),
                      order_currency: 'INR',
                      customer_details: {
                        customer_id: (data.customer_id || `CUST_${Date.now()}`).replace(/[^a-zA-Z0-9_]/g, '_').substring(0, 50),
                        customer_name: data.customer_name || 'Customer',
                        customer_email: data.customer_email || 'test@example.com',
                        customer_phone: (data.customer_phone || '9999999999').replace(/[^0-9]/g, '').slice(-10) || '9999999999'
                      },
                      order_meta: {
                        return_url: `https://amplrhealth.com/${data.return_path || ''}?order_id={order_id}`
                      }
                    })
                  });
                  
                  const responseData = await response.json();
                  console.log('Cashfree API Response:', responseData);
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify(responseData));
                } catch (error) {
                  console.error('Cashfree Proxy Error:', error);
                  res.statusCode = 500;
                  res.end(JSON.stringify({ error: error.message }));
                }
              });
            } else {
              res.statusCode = 405;
              res.end();
            }
          });
        }
      }
    ],
    server: {
      port: 3000
    }
  };
})
