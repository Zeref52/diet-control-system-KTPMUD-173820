// Đăng ký + đăng nhập một người dùng synthetic, trả về token để gọi API
const request = require('supertest');
const app = require('../../src/index');

async function createUser(email, password = 'MatKhau123') {
  await request(app).post('/api/auth/register').send({ email, password });
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return res.body.token;
}

async function findFoodId(token, name) {
  const res = await request(app).get('/api/foods/search').query({ q: name }).set('Authorization', `Bearer ${token}`);
  const food = res.body.results.find((f) => f.name === name);
  return food && food.foodId;
}

module.exports = { app, request, createUser, findFoodId };

