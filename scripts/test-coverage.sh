#!/bin/bash

# Test Coverage Script for Spot Ocean Provider
# Runs all tests and generates comprehensive coverage reports

set -e

echo "🧪 Running Spot Ocean Provider Test Suite..."
echo "============================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    local status=$1
    local message=$2
    case $status in
        "success")
            echo -e "${GREEN}✅ $message${NC}"
            ;;
        "warning")
            echo -e "${YELLOW}⚠️  $message${NC}"
            ;;
        "error")
            echo -e "${RED}❌ $message${NC}"
            ;;
        *)
            echo "$message"
            ;;
    esac
}

# Check if dependencies are installed
if [ ! -d "node_modules" ]; then
    print_status "warning" "Dependencies not found. Installing..."
    yarn install
fi

# Clean previous coverage reports
rm -rf coverage/
print_status "success" "Cleaned previous coverage reports"

# Run linting first
echo ""
echo "📋 Running linting checks..."
if yarn lint; then
    print_status "success" "Linting passed"
else
    print_status "error" "Linting failed"
    exit 1
fi

# Run type checking
echo ""
echo "🔍 Running TypeScript type checking..."
if yarn tsc --noEmit; then
    print_status "success" "Type checking passed"
else
    print_status "error" "Type checking failed"
    exit 1
fi

# Run tests with coverage
echo ""
echo "🧪 Running unit tests with coverage..."
if yarn test --coverage --watchAll=false; then
    print_status "success" "All tests passed"
else
    print_status "error" "Some tests failed"
    exit 1
fi

# Generate coverage reports
echo ""
echo "📊 Generating coverage reports..."

if [ -f "coverage/lcov-report/index.html" ]; then
    print_status "success" "HTML coverage report generated: coverage/lcov-report/index.html"
fi

if [ -f "coverage/lcov.info" ]; then
    print_status "success" "LCOV report generated: coverage/lcov.info"
fi

# Check coverage thresholds
echo ""
echo "📈 Coverage Summary:"
echo "==================="

# Extract coverage percentages from Jest output
if [ -f "coverage/coverage-summary.json" ]; then
    node -e "
        const fs = require('fs');
        const coverage = JSON.parse(fs.readFileSync('coverage/coverage-summary.json', 'utf8'));
        const total = coverage.total;
        
        console.log('Lines:      ' + total.lines.pct + '%');
        console.log('Functions:  ' + total.functions.pct + '%');
        console.log('Branches:   ' + total.branches.pct + '%');
        console.log('Statements: ' + total.statements.pct + '%');
        
        const threshold = 80;
        let failed = false;
        
        if (total.lines.pct < threshold) {
            console.log('❌ Lines coverage below ' + threshold + '%');
            failed = true;
        }
        if (total.functions.pct < threshold) {
            console.log('❌ Functions coverage below ' + threshold + '%');
            failed = true;
        }
        if (total.branches.pct < threshold) {
            console.log('❌ Branches coverage below ' + threshold + '%');
            failed = true;
        }
        if (total.statements.pct < threshold) {
            console.log('❌ Statements coverage below ' + threshold + '%');
            failed = true;
        }
        
        if (failed) {
            process.exit(1);
        } else {
            console.log('✅ All coverage thresholds met!');
        }
    "
else
    print_status "warning" "Coverage summary not found"
fi

echo ""
print_status "success" "Test coverage analysis complete!"

# Show test file coverage
echo ""
echo "📁 Test File Coverage:"
echo "====================="

find tests/ -name "*.test.ts" -o -name "*.test.tsx" | while read -r test_file; do
    echo "✓ $(basename "$test_file")"
done

# Count test files vs source files
test_count=$(find tests/ -name "*.test.ts" -o -name "*.test.tsx" | wc -l)
source_count=$(find src/ -name "*.ts" -not -name "index.ts" -not -path "*/components/index.ts" | wc -l)

echo ""
echo "📊 Test Coverage Statistics:"
echo "==========================="
echo "Test files: $test_count"
echo "Source files: $source_count"
echo "Coverage ratio: $(echo "scale=1; $test_count * 100 / $source_count" | bc)%"

echo ""
print_status "success" "Full test suite completed successfully! 🎉"

# Open coverage report if requested
if [ "$1" = "--open" ]; then
    if command -v open &> /dev/null; then
        open coverage/lcov-report/index.html
    elif command -v xdg-open &> /dev/null; then
        xdg-open coverage/lcov-report/index.html
    else
        print_status "warning" "Cannot open coverage report automatically"
    fi
fi