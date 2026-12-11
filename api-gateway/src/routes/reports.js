
const express = require('express');
const router = express.Router();
const { randomUUID } = require('crypto');

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');

// Nạp pdfkit lười: chỉ require khi xuất PDF lần đầu, để lỗi nạp module không làm sập cả API khi khởi động.
let PDFDocument = null;
function loadPdfKit() {
  if (!PDFDocument) {
    PDFDocument = require('pdfkit');
  }
  return PDFDocument;
}
const path = require('path');

const FONT_PATH = path.join(__dirname, '../../fonts/DejaVuSans.ttf');

router.use(authMiddleware);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Kiểm tra ngày YYYY-MM-DD
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

// Lấy thống kê dinh dưỡng trong khoảng thời gian
async function getReportData(userId, startDate, endDate) {
  const mealsResult = await pool.query(
    `SELECT
      COUNT(*) AS total_meals,
      COALESCE(SUM(total_calories), 0) AS total_calories,
      COALESCE(SUM(total_carbs), 0) AS total_carbs,
      COALESCE(SUM(total_protein), 0) AS total_protein,
      COALESCE(SUM(total_fat), 0) AS total_fat
    FROM meals
    WHERE user_id = $1
      AND date BETWEEN $2 AND $3`,
    [userId, startDate, endDate]
  );

  const goalsResult = await pool.query(
    `SELECT
      target_calories,
      target_carbs,
      target_protein,
      target_fat
    FROM goals
    WHERE user_id = $1`,
    [userId]
  );

  const row = mealsResult.rows[0];
  const goal = goalsResult.rows[0];

  return {
    totalMeals: Number(row.total_meals),
    nutrition: {
      calories: Number(row.total_calories),
      carbs: Number(row.total_carbs),
      protein: Number(row.total_protein),
      fat: Number(row.total_fat)
    },
    goals: goal ? {
      calories: Number(goal.target_calories),
      carbs: Number(goal.target_carbs),
      protein: Number(goal.target_protein),
      fat: Number(goal.target_fat)
    } : null
  };
}

// POST /api/reports/generate
// Tạo báo cáo thống kê
router.post('/generate', async (req, res) => {
  try {
    const userId = req.user.userId;
    const { startDate, endDate } = req.body;

    // Kiểm tra dữ liệu bắt buộc
    if (!startDate || !endDate) {
      return res.status(400).json({
        error: {
          message: 'startDate và endDate là bắt buộc',
          code: 'MISSING_FIELDS'
        }
      });
    }

    // Kiểm tra định dạng ngày
    if (!isValidDate(startDate) || !isValidDate(endDate)) {
      return res.status(400).json({
        error: {
          message: 'Ngày phải có định dạng YYYY-MM-DD hợp lệ',
          code: 'INVALID_DATE'
        }
      });
    }

    // Kiểm tra khoảng thời gian
    if (startDate > endDate) {
      return res.status(400).json({
        error: {
          message: 'startDate phải nhỏ hơn hoặc bằng endDate',
          code: 'INVALID_DATE_RANGE'
        }
      });
    }

    // Tính thống kê
    const reportData = await getReportData(
      userId,
      startDate,
      endDate
    );

    // Tạo mã báo cáo
    const reportId = randomUUID();

    // Lưu lịch sử báo cáo vào PostgreSQL
    // URL này trỏ đến API xem báo cáo file PDF.
    const reportUrl = `/api/reports/${reportId}/pdf`;

    await pool.query(
      `INSERT INTO reports (
        report_id,
        user_id,
        start_date,
        end_date,
        file_url
      )
      VALUES ($1, $2, $3, $4, $5)`,
      [
        reportId,
        userId,
        startDate,
        endDate,
        reportUrl
      ]
    );

    return res.status(200).json({
      message: 'Tạo báo cáo thành công',
      reportId,
      reportUrl,
      startDate,
      endDate,
      data: reportData
    });

  } catch (error) {
    console.error('Generate report error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể tạo báo cáo',
        code: 'GENERATE_REPORT_ERROR'
      }
    });
  }
});

// GET /api/reports/:reportId/pdf
// Tải báo cáo dinh dưỡng dưới dạng PDF
router.get('/:reportId/pdf', async (req, res) => {
  try {
    const userId = req.user.userId;
    const { reportId } = req.params;

    if (!UUID_REGEX.test(reportId)) {
      return res.status(400).json({
        error: {
          message: 'reportId không hợp lệ',
          code: 'INVALID_REPORT_ID'
        }
      });
    }

    // Kiểm tra báo cáo thuộc về người dùng hiện tại
    const result = await pool.query(
      `SELECT report_id, start_date, end_date
       FROM reports
       WHERE report_id = $1 AND user_id = $2`,
      [reportId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy báo cáo',
          code: 'REPORT_NOT_FOUND'
        }
      });
    }

    const report = result.rows[0];

    const startDate = report.start_date instanceof Date
      ? report.start_date.toISOString().slice(0, 10)
      : String(report.start_date).slice(0, 10);

    const endDate = report.end_date instanceof Date
      ? report.end_date.toISOString().slice(0, 10)
      : String(report.end_date).slice(0, 10);

    const data = await getReportData(userId, startDate, endDate);

    res.status(200);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="report-${reportId}.pdf"`
    );

    const PDF = loadPdfKit();
    const doc = new PDF({
      size: 'A4',
      margin: 50
    });

    doc.on('error', (error) => {
      console.error('Generate PDF error:', error);

      if (!res.headersSent) {
        res.status(500).json({
          error: {
            message: 'Không thể tạo báo cáo PDF',
            code: 'PDF_GENERATION_ERROR'
          }
        });
      } else {
        res.destroy(error);
      }
    });

    doc.pipe(res);

    doc.font(FONT_PATH);

    doc.fontSize(20)
      .text('BAO CAO DINH DUONG', { align: 'center' });

    doc.moveDown();

    doc.fontSize(12)
      .text(`Tu ngay: ${startDate}`)
      .text(`Den ngay: ${endDate}`)
      .text(`Ma bao cao: ${reportId}`);

    doc.moveDown();

    doc.fontSize(16).text('TONG QUAN DINH DUONG');
    doc.moveDown(0.5);

    doc.fontSize(12)
      .text(`Tong so bua an: ${data.totalMeals}`)
      .text(`Tong calories: ${data.nutrition.calories} kcal`)
      .text(`Carbohydrate: ${data.nutrition.carbs} g`)
      .text(`Protein: ${data.nutrition.protein} g`)
      .text(`Chat beo: ${data.nutrition.fat} g`);

    doc.moveDown();

    doc.fontSize(16).text('MUC TIEU DINH DUONG');

    doc.moveDown(0.5);

    if (data.goals) {
      doc.fontSize(12)
        .text(`Calories: ${data.goals.calories} kcal`)
        .text(`Carbohydrate: ${data.goals.carbs} g`)
        .text(`Protein: ${data.goals.protein} g`)
        .text(`Chat beo: ${data.goals.fat} g`);
    } else {
      doc.fontSize(12).text('Chua thiet lap muc tieu dinh duong.');
    }

    doc.end();

  } catch (error) {
    console.error('Get PDF report error:', error);

    if (!res.headersSent) {
      return res.status(500).json({
        error: {
          message: 'Không thể tạo báo cáo PDF',
          code: 'PDF_GENERATION_ERROR'
        }
      });
    }

    res.destroy(error);
  }
});

// GET /api/reports/:reportId
// Xem nội dung báo cáo đã tạo
router.get('/:reportId', async (req, res) => {
  try {
    const userId = req.user.userId;
    const { reportId } = req.params;

    if (!UUID_REGEX.test(reportId)) {
      return res.status(400).json({
        error: {
          message: 'reportId không hợp lệ',
          code: 'INVALID_REPORT_ID'
        }
      });
    }

    const result = await pool.query(
      `SELECT
        report_id,
        start_date,
        end_date,
        file_url,
        created_at
      FROM reports
      WHERE report_id = $1 AND user_id = $2`,
      [reportId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy báo cáo',
          code: 'REPORT_NOT_FOUND'
        }
      });
    }

    const report = result.rows[0];

    const reportData = await getReportData(
      userId,
      report.start_date.toISOString().slice(0, 10),
      report.end_date.toISOString().slice(0, 10)
    );

    return res.status(200).json({
      reportId: report.report_id,
      startDate: report.start_date,
      endDate: report.end_date,
      reportUrl: report.file_url,
      createdAt: report.created_at,
      data: reportData
    });

  } catch (error) {
    console.error('Get report error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể lấy báo cáo',
        code: 'GET_REPORT_ERROR'
      }
    });
  }
});

module.exports = router;
