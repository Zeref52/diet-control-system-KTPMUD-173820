
class PDFDocument {
  constructor() {
    this.events = {};
    this.output = null;
  }

  on(event, callback) {
    this.events[event] = callback;
    return this;
  }

  pipe(output) {
    this.output = output;
    return output;
  }

  font() {
    return this;
  }

  fontSize() {
    return this;
  }

  text() {
    return this;
  }

  moveDown() {
    return this;
  }

  end() {
    if (!this.output) {
      const error = new Error('PDF output stream chưa được thiết lập');

      if (this.events.error) {
        this.events.error(error);
      }

      return;
    }

    this.output.end(Buffer.from('PDF test mock'));
  }
}

module.exports = PDFDocument;
