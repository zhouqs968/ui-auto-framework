pipeline {
  agent { docker { image 'mcr.microsoft.com/playwright:v1.61.1-noble' } }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('UI Test') { steps { sh 'ENV=test npm test' } }
  }
  post {
    always {
      archiveArtifacts artifacts: 'reports/**/*,test-results/**/*', allowEmptyArchive: true
      junit testResults: 'reports/junit-result.xml', allowEmptyResults: true
    }
  }
}
